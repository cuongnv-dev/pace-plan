import type { SyncedRun } from '@paceplan/core';
import { Settings } from 'react-native';

import { toIsoDate } from '@/i18n/isoDate';

import * as native from '../../modules/health-runs';
import type { HealthRun } from '../../modules/health-runs';

export const { isAvailable, deviceId } = native;

/** The `-e2eRunKm <km>` launch argument: the flows cannot fill Apple Health. Null outside E2E builds, so a shipped app ignores it. */
function e2eRunKm(): number | null {
  if (process.env.EXPO_PUBLIC_E2E !== '1') return null;
  const km = Number(Settings.get('e2eRunKm')); // iOS gives text
  return km > 0 ? km : null;
}

export async function requestAccess(): Promise<void> {
  if (e2eRunKm() === null) await native.requestAccess();
}

/** Runs that started at `sinceMs` or later and what changed since `anchor` (null: everything). */
export async function readRuns(sinceMs: number, anchor: string | null): ReturnType<typeof native.readRuns> {
  const km = e2eRunKm();
  if (km !== null) {
    const startMs = new Date().setHours(0, 5, 0, 0);
    const run = { uuid: 'e2e00000-0000-4000-8000-000000000001', startMs, endMs: startMs + 2_700_000, durationS: 2700, distanceM: km * 1000, avgHr: null };
    return { runs: [run], deleted: [], anchor: 'e2e' };
  }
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
      // shortcut: the day is the phone's time zone at sync time; store the workout's own zone if runners who travel report a wrong day
      const start = new Date(r.startMs);
      const avgHr = r.avgHr === null ? null : Math.round(r.avgHr);
      return {
        uuid: r.uuid.toLowerCase(),
        startedAt: start.toISOString(),
        date: toIsoDate(start),
        distanceM: Math.round(r.distanceM ?? 0),
        durationS: Math.round(r.durationS),
        endedAt: new Date(r.endMs).toISOString(),
        avgHr: avgHr !== null && avgHr >= 30 && avgHr <= 250 ? avgHr : null,
      };
    })
    .filter((r) => r.distanceM > 0 && r.durationS > 0);
}
