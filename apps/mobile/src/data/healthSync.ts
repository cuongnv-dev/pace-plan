import { newRuns, type IsoDate } from '@paceplan/core';

import { storedSession } from '@/auth/supabase';
import { fromIsoDate } from '@/i18n/isoDate';
import { reportFailure } from '@/monitoring/errors';

import type { DataError } from './failure';
import { readRuns, toSyncedRuns } from './health';
import { getConnection, setConnection } from './healthConnection';
import { addRuns, deleteRuns, fillHeartRates, loadRuns } from './runsApi';

export type SyncResult = { ok: true; changed: boolean } | { ok: false; error: DataError | 'locked' };

/** The connection, if it is still on and this account is still the signed-in one: the database answers for whoever is. */
function current(userId: string) {
  const connection = getConnection(userId);
  return connection === 'later' || storedSession()?.user.id !== userId ? null : connection;
}

/**
 * Brings the plan's runs from Apple Health to the database. The anchor is stored last, so whatever fails is read again;
 * a stop or an account change during a wait ends it there.
 * `full` reads everything again: the runner may have given access to older runs or to heart rate, which iOS does not report.
 * shortcut: if the kept copy of a run is deleted in Health, its other copy does not come back; read without the anchor if runners report it
 */
export async function syncHealth(userId: string, plan: { id: number; first: IsoDate; last: IsoDate }, full = false): Promise<SyncResult> {
  const connection = current(userId);
  if (!connection) return { ok: true, changed: false };
  // The sync of another plan may have skipped a run of this one.
  const anchor = !full && connection.planId === plan.id ? connection.anchor : null;

  let read: Awaited<ReturnType<typeof readRuns>>;
  try {
    read = await readRuns(fromIsoDate(plan.first).getTime(), anchor);
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_HEALTH_LOCKED') return { ok: false, error: 'locked' };
    reportFailure('health', { code: 'ERR_HEALTH' });
    return { ok: false, error: 'failed' };
  }
  if (!current(userId)) return { ok: true, changed: false };

  const incoming = toSyncedRuns(read.runs).filter((r) => r.date <= plan.last);
  let changed = false;
  if (incoming.length > 0 || read.deleted.length > 0) {
    const stored = await loadRuns(plan.first);
    if (!stored.ok) return stored;
    if (!current(userId)) return { ok: true, changed };

    const deleted = stored.runs.filter((r) => read.deleted.includes(r.uuid));
    // A deleted run must not hide the copy that replaces it.
    const kept = stored.runs.filter((r) => !deleted.includes(r));
    const added = newRuns(kept, incoming);
    if (added.length > 0) {
      const res = await addRuns(userId, added);
      if (!res.ok) return res;
      changed = true;
      if (!current(userId)) return { ok: true, changed };
    }
    const filled = kept.flatMap((r) => {
      const avgHr = r.avgHr === null ? incoming.find((i) => i.uuid === r.uuid)?.avgHr : null;
      return avgHr ? [{ ...r, avgHr }] : [];
    });
    if (filled.length > 0) {
      const res = await fillHeartRates(userId, filled);
      if (!res.ok) return res;
      changed = true;
      if (!current(userId)) return { ok: true, changed };
    }
    if (deleted.length > 0) {
      const res = await deleteRuns(deleted.map((r) => r.uuid));
      if (!res.ok) return res;
      changed = true;
      if (!current(userId)) return { ok: true, changed };
    }
  }

  // Only a run with a distance shows that workouts and distance are allowed: iOS never reports a refusal. Without one the
  // old anchor stays, so the old runs still come once the runner allows them.
  const allowed = read.runs.some((r) => r.distanceM !== null);
  setConnection(userId, { planId: plan.id, anchor: allowed ? read.anchor : anchor, syncedAt: new Date().toISOString() });
  return { ok: true, changed };
}
