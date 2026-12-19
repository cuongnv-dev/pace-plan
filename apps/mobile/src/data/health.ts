import type { SyncedRun } from '@paceplan/core';

import { toIsoDate } from '@/i18n/isoDate';

import * as native from '../../modules/health-runs';
import type { HealthRun } from '../../modules/health-runs';

export const { isAvailable, requestAccess } = native;

/** Runs that started at `sinceMs` or later and what changed since `anchor` (null: everything). */
export async function readRuns(sinceMs: number, anchor: string | null): ReturnType<typeof native.readRuns> {
  const res = await native.readRuns(sinceMs, anchor);
  return { ...res, deleted: res.deleted.map((uuid) => uuid.toLowerCase()) };
}

/**
 * Runs as the database takes them: whole numbers, lower-case ids, the runner's local day. A run without km or time is
 * dropped and an impossible heart rate left out, because one row the database refuses fails the whole upload.
 */
export function toSyncedRuns(runs: HealthRun[]): SyncedRun[] {
  return runs
    .map((r) => {
      const start = new Date(r.startMs);
      const avgHr = r.avgHr === null ? null : Math.round(r.avgHr);
      return {
        uuid: r.uuid.toLowerCase(),
        startedAt: start.toISOString(),
        date: toIsoDate(start),
        distanceM: Math.round(r.distanceM ?? 0),
        durationS: Math.round(r.durationS),
        avgHr: avgHr !== null && avgHr >= 30 && avgHr <= 250 ? avgHr : null,
      };
    })
    .filter((r) => r.distanceM > 0 && r.durationS > 0);
}
