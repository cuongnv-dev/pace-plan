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
  ended_at: r.endedAt,
  avg_hr: r.avgHr,
});
const CONFLICT = 'user_id,health_uuid';
/** The most rows the server gives in one answer (`max_rows`); it does not say that there are more. */
const PAGE = 1000;
/** The ids of a delete travel in the URL, which the server refuses above about 8 KB (200 ids). */
const DELETE_GROUP = 100;

/**
 * The runs from `from` on, oldest first. RLS keeps it to the signed-in user.
 * shortcut: a row added or removed between two pages can repeat or skip one until the next load; page by the last row's start and id if runners pass 1,000 runs
 */
export async function loadRuns(from: IsoDate): Promise<{ ok: true; runs: RunLog[] } | { ok: false; error: DataError }> {
  const runs: RunLog[] = [];
  for (let at = 0; ; at += PAGE) {
    const res = await supabase
      .from('run_logs')
      .select('health_uuid, started_at, run_date, distance_m, duration_s, ended_at, avg_hr, session_id, free_run')
      .gte('run_date', from)
      .order('started_at', { ascending: true })
      .order('health_uuid', { ascending: true }) // runs that start together: no page may repeat or skip one
      .range(at, at + PAGE - 1);
    if (res.error) return failure(res);
    const rows = res.data ?? [];
    for (const r of rows) {
      runs.push({
        uuid: r.health_uuid,
        // Postgres sends "+00:00" text; the app keeps one ISO form.
        startedAt: new Date(r.started_at).toISOString(),
        date: r.run_date,
        distanceM: r.distance_m,
        durationS: r.duration_s,
        endedAt: r.ended_at && new Date(r.ended_at).toISOString(),
        avgHr: r.avg_hr,
        sessionId: r.session_id,
        freeRun: r.free_run,
      });
    }
    if (rows.length < PAGE) return { ok: true, runs };
  }
}

/** Stores runs; one whose id is already stored is left untouched (its answers stay), so a repeat is safe. */
export async function addRuns(userId: string, runs: SyncedRun[]): Promise<Write> {
  if (runs.length === 0) return { ok: true };
  const res = await supabase.from('run_logs').upsert(runs.map((r) => toRow(userId, r)), { onConflict: CONFLICT, ignoreDuplicates: true });
  return res.error ? failure(res) : { ok: true };
}

/** Writes stored runs again with the heart rate or the end they lacked. The session answer is not sent: one given meanwhile stays. */
export async function fillRuns(userId: string, runs: SyncedRun[]): Promise<Write> {
  const res = await supabase.from('run_logs').upsert(runs.map((r) => toRow(userId, r)), { onConflict: CONFLICT });
  return res.error ? failure(res) : { ok: true };
}

/**
 * Stores runs with their session answers in one request, all or nothing, in the order given: a run that gives its
 * session up goes before the run that takes it, or the session's one-run index refuses both. `feel`, `bad_conditions`
 * and `notes` are not sent: answers stored later stay.
 */
export async function moveAnswers(userId: string, runs: RunLog[]): Promise<Write> {
  const rows = runs.map((r) => ({ ...toRow(userId, r), session_id: r.sessionId, free_run: r.freeRun }));
  const res = await supabase.from('run_logs').upsert(rows, { onConflict: CONFLICT });
  return res.error ? failure(res) : { ok: true };
}

const writeAnswer = (userId: string, uuid: string, sessionId: number | null, freeRun: boolean) =>
  supabase.from('run_logs').update({ session_id: sessionId, free_run: freeRun }).eq('user_id', userId).eq('health_uuid', uuid).select('id');

/**
 * Writes the runner's session answers on stored runs, in the order given: the released run first, or the session's
 * one-run index refuses the swap. It only updates: a run that a sync of another phone has deleted must not come back.
 */
export async function linkRuns(userId: string, runs: RunLog[]): Promise<Write> {
  for (const [i, r] of runs.entries()) {
    const res = await writeAnswer(userId, r.uuid, r.sessionId, r.freeRun);
    if (!res.error && res.data.length) continue;
    // The run before gave its session up for this one: it gets it back, tried once. If that fails too, the session has no
    // run until the runner picks again. If only the answer was lost, this one holds the session and the index refuses it.
    if (i > 0) await writeAnswer(userId, runs[i - 1].uuid, r.sessionId, false);
    return res.error ? failure(res) : { ok: false, error: 'failed' };
  }
  return { ok: true };
}

/** Deletes runs by their Apple Health id; safe to repeat. */
export async function deleteRuns(uuids: string[]): Promise<Write> {
  for (let i = 0; i < uuids.length; i += DELETE_GROUP) {
    const res = await supabase.from('run_logs').delete().in('health_uuid', uuids.slice(i, i + DELETE_GROUP));
    if (res.error) return failure(res);
  }
  return { ok: true };
}
