import type { IsoDate, Plan, PlanInput, RaceResult } from '@paceplan/core';

import type { Json } from '@/auth/database.types';
import { supabase } from '@/auth/supabase';
import { toIsoDate } from '@/components/ResultForm/resultForm.logic';

import { fromPlanRows, toPlanRows } from './planRows.logic';
import { saveVdot } from './vdotApi';

export type Profile = {
  displayName: string | null;
  birthYear: number | null;
  sex: 'male' | 'female' | null;
  weightKg: number | null;
  heightCm: number | null;
};
export type VdotEntry = {
  id: number;
  vdot: number;
  appliedOn: IsoDate;
  result: (RaceResult & { id: number; badConditions: boolean }) | null;
};
export type PlanData = {
  /** The current VDOT: the newest entry's. */
  vdot: number | null;
  /** Newest first. */
  vdotHistory: VdotEntry[];
  active: { id: number; input: PlanInput; plan: Plan } | null;
  profile: Profile | null;
};
export type DataError = 'network' | 'failed';

// PostgREST resolves (never throws) on a transport failure, with status 0.
export const failure = (res: { status: number }) => ({
  ok: false as const,
  error: (res.status === 0 ? 'network' : 'failed') as DataError,
});

/** The VDOT history (newest first) and the active plan with its sessions. RLS keeps it to the signed-in user. */
export async function loadPlanData(): Promise<{ ok: true; data: PlanData } | { ok: false; error: DataError }> {
  const [history, plan, profileRow] = await Promise.all([
    supabase
      .from('vdot_history')
      .select('id, vdot, applied_at, results(id, distance_m, duration_s, result_date, bad_conditions)')
      .order('applied_at', { ascending: false }),
    supabase.from('plans').select('id, input, weeks, peak_km, max_long_run_km').eq('status', 'active').maybeSingle(),
    supabase.from('profiles').select('display_name, birth_year, sex, weight_kg, height_cm').maybeSingle(),
  ]);
  if (history.error) return failure(history);
  if (plan.error) return failure(plan);
  if (profileRow.error) return failure(profileRow);
  const vdotHistory: VdotEntry[] = (history.data ?? []).map((h) => ({
    id: h.id,
    vdot: h.vdot,
    appliedOn: toIsoDate(new Date(h.applied_at)),
    result: h.results && {
      id: h.results.id,
      distanceM: h.results.distance_m,
      durationS: h.results.duration_s,
      date: h.results.result_date,
      badConditions: h.results.bad_conditions,
    },
  }));
  const current = vdotHistory[0]?.vdot ?? null;
  const p = profileRow.data;
  const profile: Profile | null = p && {
    displayName: p.display_name,
    birthYear: p.birth_year,
    sex: p.sex as Profile['sex'],
    weightKg: p.weight_kg,
    heightCm: p.height_cm,
  };
  if (!plan.data) return { ok: true, data: { vdot: current, vdotHistory, active: null, profile } };

  const sessions = await supabase.from('planned_sessions').select('week_index, session_date, kind, steps').eq('plan_id', plan.data.id);
  if (sessions.error) return failure(sessions);
  const row = plan.data as unknown as Parameters<typeof fromPlanRows>[0] & {
    id: number;
  };
  const rows = sessions.data as unknown as Parameters<typeof fromPlanRows>[1];
  return {
    ok: true,
    data: {
      vdot: current,
      vdotHistory,
      active: { id: row.id, input: row.input, plan: fromPlanRows(row, rows) },
      profile,
    },
  };
}

/** Upserts the optional personal fields (spec 7.10); safe to repeat. */
export async function saveProfile(userId: string, profile: Profile): Promise<{ ok: true } | { ok: false; error: DataError }> {
  const res = await supabase.from('profiles').upsert(
    {
      user_id: userId,
      display_name: profile.displayName,
      birth_year: profile.birthYear,
      sex: profile.sex,
      weight_kg: profile.weightKg,
      height_cm: profile.heightCm,
    },
    { onConflict: 'user_id' },
  );
  return res.error ? failure(res) : { ok: true };
}

/**
 * Saves a new plan. With `firstResult` (no VDOT yet, D4d) the result and its VDOT go first; they are true facts even
 * if the plan write fails, so a retry passes `firstResult: null` once the VDOT exists (D4g). When only the result was
 * stored, the failure carries its id and the retry passes it back, so no second result is added.
 */
export async function savePlan(args: {
  userId: string;
  input: PlanInput;
  plan: Plan;
  firstResult: RaceResult | null;
  firstResultId?: number;
}): Promise<{ ok: true; planId: number } | { ok: false; error: DataError; firstResultSaved: boolean; firstResultId?: number }> {
  const { userId, input, plan, firstResult } = args;
  const { firstResultId } = args;
  const fail = (res: { status: number }, firstResultSaved: boolean) => ({ ...failure(res), firstResultSaved });
  if (firstResult) {
    const saved = await saveVdot({ userId, result: firstResult, badConditions: false, vdot: input.vdot, resultId: firstResultId });
    if (!saved.ok) return { ok: false, error: saved.error, firstResultSaved: false, firstResultId: saved.resultId };
  }
  const rows = toPlanRows(plan) as unknown as {
    p_weeks: Json;
    p_sessions: Json;
    p_peak_km: number;
    p_max_long_run_km: number;
  };
  const created = await supabase.rpc('create_plan', {
    p_input: input as unknown as Json,
    ...rows,
    p_disclaimer_accepted: true,
  });
  return created.error ? fail(created, firstResult !== null) : { ok: true, planId: created.data };
}
