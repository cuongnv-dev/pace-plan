import { matchSingleRuns, mondayWeeks, type IsoDate, type Plan, type PlanInput, type RaceResult, type RunLog } from '@paceplan/core';

import type { Json } from '@/auth/database.types';
import { supabase } from '@/auth/supabase';
import { toIsoDate } from '@/i18n/isoDate';

import { failure, type DataError, type Write } from './failure';
import { fromPlanRows, pastRaces, toPlanRows } from './planRows.logic';
import { loadRuns } from './runsApi';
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
  /** The runner's calendar day when they confirmed it, wherever the phone is now. */
  appliedOn: IsoDate;
  result: (RaceResult & { id: number; badConditions: boolean }) | null;
};
export type PlanData = {
  /** The current VDOT: the newest entry's. */
  vdot: number | null;
  /** Newest first. */
  vdotHistory: VdotEntry[];
  /** Synced runs from the Monday of the active plan's first week, oldest first; empty without a plan. The only run of a session's day is tied to it here, not in the database. */
  runs: RunLog[];
  /** The ids of the runs tied here: the runner has not answered for them. */
  tiedByApp: string[];
  /** The race sessions run under earlier plans, by day: their runs are not in the week km. */
  pastRaces: Record<IsoDate, number>;
  /** The id of each planned session by its day. */
  active: { id: number; input: PlanInput; plan: Plan; sessionIds: Record<IsoDate, number> } | null;
  profile: Profile | null;
};

/** The VDOT history (newest first) and the active plan with its sessions. RLS keeps it to the signed-in user. */
export async function loadPlanData(): Promise<{ ok: true; data: PlanData } | { ok: false; error: DataError }> {
  const [history, plan, profileRow] = await Promise.all([
    supabase
      .from('vdot_history')
      .select('id, vdot, applied_at, applied_on, results(id, distance_m, duration_s, result_date, bad_conditions)')
      .order('applied_at', { ascending: false })
      .order('id', { ascending: false }),
    supabase.from('plans').select('id, input, weeks, peak_km, max_long_run_km').eq('status', 'active').maybeSingle(),
    supabase.from('profiles').select('display_name, birth_year, sex, weight_kg, height_cm').maybeSingle(),
  ]);
  if (history.error) return failure(history);
  if (plan.error) return failure(plan);
  if (profileRow.error) return failure(profileRow);
  const vdotHistory: VdotEntry[] = (history.data ?? []).map((h) => ({
    id: h.id,
    vdot: h.vdot,
    appliedOn: h.applied_on ?? toIsoDate(new Date(h.applied_at)), // no day: stored by an older app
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
  if (!plan.data) return { ok: true, data: { vdot: current, vdotHistory, runs: [], tiedByApp: [], pastRaces: {}, active: null, profile } };

  const row = plan.data as unknown as Parameters<typeof fromPlanRows>[0] & {
    id: number;
  };
  const [sessions, runs, races] = await Promise.all([
    supabase.from('planned_sessions').select('id, week_index, session_date, kind, steps').eq('plan_id', row.id),
    loadRuns(mondayWeeks(fromPlanRows(row, []))[0].start), // the days need no sessions
    supabase.from('planned_sessions').select('id, session_date, plans(today:input->>today)').eq('kind', 'race').order('plan_id'),
  ]);
  if (sessions.error) return failure(sessions);
  if (!runs.ok) return runs;
  if (races.error) return failure(races);
  const rows = sessions.data as unknown as Parameters<typeof fromPlanRows>[1];
  const built = fromPlanRows(row, rows);
  const sessionIds: Record<IsoDate, number> = Object.fromEntries(sessions.data.map((x) => [x.session_date, x.id]));
  const past = pastRaces(races.data);
  const tied = matchSingleRuns({ ...sessionIds, ...past }, runs.runs); // the race of the plan before may be on this one's first day
  return {
    ok: true,
    data: {
      vdot: current,
      vdotHistory,
      runs: tied,
      tiedByApp: tied.filter((r, i) => r.sessionId !== runs.runs[i].sessionId).map((r) => r.uuid),
      pastRaces: past,
      active: { id: row.id, input: row.input, plan: built, sessionIds },
      profile,
    },
  };
}

const PROFILE_COLUMNS = {
  displayName: 'display_name',
  birthYear: 'birth_year',
  sex: 'sex',
  weightKg: 'weight_kg',
  heightCm: 'height_cm',
} as const satisfies Record<keyof Profile, string>;

/** Upserts the given personal fields (spec 7.10) and leaves the others as they are: another phone may have changed them. Safe to repeat. */
export async function saveProfile(userId: string, changes: Partial<Profile>): Promise<Write> {
  const fields = Object.entries(changes);
  if (!fields.length) return { ok: true };
  const columns = Object.fromEntries(fields.map(([key, value]) => [PROFILE_COLUMNS[key as keyof Profile], value]));
  const res = await supabase.from('profiles').upsert({ user_id: userId, ...columns }, { onConflict: 'user_id' });
  return res.error ? failure(res) : { ok: true };
}

/** The database gives the keys of a stored input back in its own order. */
const sameInput = (a: PlanInput, b: PlanInput) => {
  const text = (input: PlanInput) => JSON.stringify(input, Object.keys(input).sort());
  return text(a) === text(b);
};

/**
 * Saves a new plan. With `firstResult` (no VDOT yet, D4d) the result and its VDOT go first; they are true facts even
 * if the plan write fails, so a retry passes `firstResult: null` once the VDOT exists (D4g).
 * After a try without an answer: `tried` are the first results it may have stored, `planTried` says that it may have stored
 * the plan. A result of it that is no longer the one entered is removed, and its plan is not created twice.
 */
export async function savePlan(args: {
  userId: string;
  input: PlanInput;
  plan: Plan;
  firstResult: RaceResult | null;
  tried?: RaceResult[];
  planTried?: boolean;
}): Promise<{ ok: true; planId: number } | { ok: false; error: DataError; firstResultSaved: boolean }> {
  const { userId, input, plan, firstResult, tried = [], planTried } = args;
  const fail = (res: Parameters<typeof failure>[0], firstResultSaved: boolean) => ({ ...failure(res), firstResultSaved });
  if (firstResult) {
    const saved = await saveVdot({
      userId, result: firstResult, badConditions: false, vdot: input.vdot,
      tried: tried.map((result) => ({ result, badConditions: false })),
    });
    if (!saved.ok) return { ...saved, firstResultSaved: false };
  }
  if (planTried) {
    const active = await supabase.from('plans').select('id, input').eq('status', 'active').maybeSingle();
    if (active.error) return fail(active, firstResult !== null);
    if (active.data && sameInput(active.data.input as unknown as PlanInput, input)) return { ok: true, planId: active.data.id };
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
