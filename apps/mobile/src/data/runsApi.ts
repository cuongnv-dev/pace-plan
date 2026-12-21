import type { IsoDate, RunLog, SyncedRun } from '@paceplan/core';

import { supabase } from '@/auth/supabase';

import { failure, type DataError, type Write } from './failure';

const toRow = (userId: string, r: SyncedRun) => ({
  user_id: userId,
  health_uuid: r.uuid,
  started_at: r.startedAt,
  run_date: r.date,
  distance_m: r.distanceM,
  duration_s: r.durationS,
  avg_hr: r.avgHr,
});
const CONFLICT = 'user_id,health_uuid';

/** The runs from `from` on, oldest first. RLS keeps it to the signed-in user. */
export async function loadRuns(from: IsoDate): Promise<{ ok: true; runs: RunLog[] } | { ok: false; error: DataError }> {
  const res = await supabase
    .from('run_logs')
    .select('health_uuid, started_at, run_date, distance_m, duration_s, avg_hr, session_id, free_run')
    .gte('run_date', from)
    .order('started_at', { ascending: true });
  if (res.error) return failure(res);
  return {
    ok: true,
    runs: (res.data ?? []).map((r) => ({
      uuid: r.health_uuid,
      // Postgres sends "+00:00" text; the app keeps one ISO form.
      startedAt: new Date(r.started_at).toISOString(),
      date: r.run_date,
      distanceM: r.distance_m,
      durationS: r.duration_s,
      endedAt: null, // not stored yet
      avgHr: r.avg_hr,
      sessionId: r.session_id,
      freeRun: r.free_run,
    })),
  };
}

/** Stores runs; one whose id is already stored is left untouched (its answers stay), so a repeat is safe. */
export async function addRuns(userId: string, runs: SyncedRun[]): Promise<Write> {
  if (runs.length === 0) return { ok: true };
  const res = await supabase.from('run_logs').upsert(runs.map((r) => toRow(userId, r)), { onConflict: CONFLICT, ignoreDuplicates: true });
  return res.error ? failure(res) : { ok: true };
}

/** Writes stored runs again with the heart rate they lacked. The session answer is not sent: one given meanwhile stays. */
export async function fillHeartRates(userId: string, runs: SyncedRun[]): Promise<Write> {
  const res = await supabase.from('run_logs').upsert(runs.map((r) => toRow(userId, r)), { onConflict: CONFLICT });
  return res.error ? failure(res) : { ok: true };
}

/**
 * Writes the session answers of stored runs in one request, all or nothing, in the order given (the released run
 * first, or the session's one-run index refuses the swap). `feel`, `bad_conditions` and `notes` are not sent: answers stored later stay.
 */
export async function linkRuns(userId: string, runs: RunLog[]): Promise<Write> {
  if (runs.length === 0) return { ok: true };
  const rows = runs.map((r) => ({ ...toRow(userId, r), session_id: r.sessionId, free_run: r.freeRun }));
  const res = await supabase.from('run_logs').upsert(rows, { onConflict: CONFLICT });
  return res.error ? failure(res) : { ok: true };
}

/** Deletes runs by their Apple Health id; safe to repeat. */
export async function deleteRuns(uuids: string[]): Promise<Write> {
  if (uuids.length === 0) return { ok: true };
  const res = await supabase.from('run_logs').delete().in('health_uuid', uuids);
  return res.error ? failure(res) : { ok: true };
}
