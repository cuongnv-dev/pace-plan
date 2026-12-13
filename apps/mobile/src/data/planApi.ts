import type { Plan, PlanInput, RaceResult } from '@paceplan/core';

import type { Json } from '@/auth/database.types';
import { supabase } from '@/auth/supabase';

import { fromPlanRows, toPlanRows } from './planRows.logic';

export type PlanData = {
  vdot: number | null;
  active: { id: number; input: PlanInput; plan: Plan } | null;
};
type DataError = 'network' | 'failed';

// PostgREST resolves (never throws) on a transport failure, with status 0.
const failure = (res: { status: number }) => ({
  ok: false as const,
  error: (res.status === 0 ? 'network' : 'failed') as DataError,
});

/** The current VDOT (latest applied_at) and the active plan with its sessions. RLS keeps it to the signed-in user. */
export async function loadPlanData(): Promise<{ ok: true; data: PlanData } | { ok: false; error: DataError }> {
  const vdot = await supabase.from('vdot_history').select('vdot').order('applied_at', { ascending: false }).limit(1).maybeSingle();
  if (vdot.error) return failure(vdot);
  const plan = await supabase.from('plans').select('id, input, weeks, peak_km, max_long_run_km').eq('status', 'active').maybeSingle();
  if (plan.error) return failure(plan);
  const current = vdot.data?.vdot ?? null;
  if (!plan.data) return { ok: true, data: { vdot: current, active: null } };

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
      active: { id: row.id, input: row.input, plan: fromPlanRows(row, rows) },
    },
  };
}

/**
 * Saves a new plan. With `firstResult` (no VDOT yet, D4d) the result and its VDOT go first; they are true facts even
 * if the plan write fails, so a retry passes `firstResult: null` once the VDOT exists (D4g).
 */
export async function savePlan(args: {
  userId: string;
  input: PlanInput;
  plan: Plan;
  firstResult: RaceResult | null;
}): Promise<{ ok: true; planId: number } | { ok: false; error: DataError }> {
  const { userId, input, plan, firstResult } = args;
  if (firstResult) {
    const result = await supabase
      .from('results')
      .insert({
        user_id: userId,
        distance_m: firstResult.distanceM,
        duration_s: firstResult.durationS,
        result_date: firstResult.date,
        source: 'pace',
      })
      .select('id')
      .single();
    if (result.error) return failure(result);
    const vdot = await supabase.from('vdot_history').insert({ user_id: userId, vdot: input.vdot, result_id: result.data.id });
    if (vdot.error) return failure(vdot);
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
  return created.error ? failure(created) : { ok: true, planId: created.data };
}
