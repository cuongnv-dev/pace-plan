import type { RunLog } from '@paceplan/core';

import type { PlanData } from './planApi';

/** A PlanData for tests: empty (a new user) unless the patch says otherwise. */
export const planData = (patch: Partial<PlanData> = {}): PlanData => ({ vdot: null, vdotHistory: [], runs: [], pastRaces: {}, tiedByApp: [], active: null, profile: null, ...patch });

/** A synced run for tests: 8,2 km in 45 minutes from 06:12 local time, not answered yet. */
export const runLog = (patch: Partial<RunLog> = {}): RunLog => ({
  uuid: 'run',
  startedAt: new Date(2026, 11, 16, 6, 12).toISOString(),
  date: '2026-12-16',
  distanceM: 8200,
  durationS: 2700,
  endedAt: null,
  avgHr: 148,
  sessionId: null,
  freeRun: false,
  ...patch,
});
