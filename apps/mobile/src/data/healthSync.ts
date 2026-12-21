import { keepAnswers, newRuns, type IsoDate } from '@paceplan/core';

import { storedSession } from '@/auth/supabase';
import { fromIsoDate } from '@/i18n/isoDate';
import { reportFailure } from '@/monitoring/errors';

import type { DataError, Write } from './failure';
import { readRuns, toSyncedRuns } from './health';
import { getConnection, setConnection } from './healthConnection';
import { addRuns, deleteRuns, fillRuns, loadRuns, moveAnswers } from './runsApi';

export type SyncResult = { ok: true; changed: boolean } | { ok: false; error: DataError | 'locked' };

/** The connection, if it is still on and this account is still the signed-in one: the database answers for whoever is. */
function current(userId: string) {
  const connection = getConnection(userId);
  return connection === 'later' || storedSession()?.user.id !== userId ? null : connection;
}

/** The version of what a sync stores. 1: the end of a run. A connection of an older app reads everything once more. */
const VERSION = 1;

type Read = Awaited<ReturnType<typeof readRuns>>;
const isLocked = (e: unknown) => (e as { code?: string }).code === 'ERR_HEALTH_LOCKED';

/**
 * Every run, with the deletions since `anchor`: iOS does not promise any in a read without one. The anchor is read last
 * and gives its new runs too, so a run written again between the two reads is not lost.
 */
async function readEverything(sinceMs: number, anchor: string | null): Promise<Read> {
  const all = await readRuns(sinceMs, null);
  if (anchor === null) return all;
  try {
    const recent = await readRuns(sinceMs, anchor);
    return { runs: [...all.runs, ...recent.runs], deleted: [...all.deleted, ...recent.deleted], anchor: recent.anchor };
  } catch (e) {
    if (isLocked(e)) throw e;
    reportFailure('health', { code: 'ERR_HEALTH' }); // an anchor that iOS refuses must not stop the runner's own sync
    return all;
  }
}

/**
 * Brings the plan's runs from Apple Health to the database. The anchor is stored last, so whatever fails is read again;
 * a stop or an account change during a wait ends it there. The next sync gets the same changes and does what is left.
 * `full` reads everything again: the runner may have given access to older runs or to heart rate, which iOS does not report.
 * shortcut: if the kept copy of a run is deleted in Health, its other copy does not come back; read without the anchor if runners report it
 */
export async function syncHealth(userId: string, plan: { id: number; first: IsoDate; last: IsoDate }, full = false): Promise<SyncResult> {
  const connection = current(userId);
  if (!connection) return { ok: true, changed: false };
  // The sync of another plan may have skipped a run of this one.
  const anchor = connection.planId === plan.id ? connection.anchor : null;
  const everything = full || anchor === null || connection.empty === true || connection.version !== VERSION;

  let read: Read;
  try {
    const sinceMs = fromIsoDate(plan.first).getTime();
    read = await (everything ? readEverything(sinceMs, anchor) : readRuns(sinceMs, anchor));
  } catch (e) {
    if (isLocked(e)) return { ok: false, error: 'locked' };
    reportFailure('health', { code: 'ERR_HEALTH' });
    return { ok: false, error: 'failed' };
  }
  if (!current(userId)) return { ok: true, changed: false };

  // Deleted between the two reads of `readEverything`: listed by the first one only.
  const incoming = toSyncedRuns(read.runs).filter((r) => r.date <= plan.last && !read.deleted.includes(r.uuid));
  let changed = false;
  if (incoming.length > 0 || read.deleted.length > 0) {
    const stored = await loadRuns(plan.first);
    if (!stored.ok) return stored;
    if (!current(userId)) return { ok: true, changed };

    const deleted = stored.runs.filter((r) => read.deleted.includes(r.uuid));
    // A deleted run must not hide the copy that replaces it.
    const before = stored.runs.filter((r) => !deleted.includes(r));
    // An older app stored no end, and the runner may allow heart rate later.
    const kept = before.map((r) => {
      const now = incoming.find((i) => i.uuid === r.uuid);
      return now ? { ...r, avgHr: r.avgHr ?? now.avgHr, endedAt: r.endedAt ?? now.endedAt } : r;
    });
    const { added, replaced } = newRuns(kept, incoming);
    const filled = kept.filter((r, i) => (r.avgHr !== before[i].avgHr || r.endedAt !== before[i].endedAt) && !replaced.includes(r));
    const gone = [...deleted, ...replaced];

    // A run that an app deleted and wrote again keeps the runner's answer, and so does a much longer copy. A stored run can
    // be the new one too: a sync may have been cut before it deleted the old one.
    const open = kept.filter((r) => r.sessionId === null && !r.freeRun && !replaced.includes(r));
    const answered = keepAnswers(gone, [...added, ...open]).filter((r) => r.sessionId !== null || r.freeRun);
    const givenUp = gone.filter((r) => r.sessionId !== null && answered.some((a) => a.sessionId === r.sessionId));

    // The answers go first and in one request, so at every moment one stored run holds each answer. A stop before the
    // delete leaves the old run without its answer beside the new one that has it.
    const steps: [unknown[], () => Promise<Write>][] = [
      [answered, () => moveAnswers(userId, [...givenUp.map((r) => ({ ...r, sessionId: null })), ...answered])],
      [added, () => addRuns(userId, added)],
      [filled, () => fillRuns(userId, filled)],
      [gone, () => deleteRuns(gone.map((r) => r.uuid))],
    ];
    for (const [runs, write] of steps) {
      if (runs.length === 0) continue;
      const res = await write();
      if (!res.ok) return res;
      changed = true;
      if (!current(userId)) return { ok: true, changed };
    }
  }

  // Only a run with a distance shows that workouts and distance are allowed: iOS never reports a refusal. Without one the
  // old anchor stays, so the old runs, and the deletions since, still come once the runner allows them.
  const allowed = read.runs.some((r) => r.distanceM !== null);
  setConnection(userId, {
    planId: plan.id,
    anchor: allowed ? read.anchor : anchor,
    syncedAt: new Date().toISOString(),
    version: VERSION,
    ...(everything && !allowed ? { empty: true } : {}),
  });
  return { ok: true, changed };
}
