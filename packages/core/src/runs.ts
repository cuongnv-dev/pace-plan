import { RUN_SYNC } from './rules';
import { addDays } from './plan/dates';
import type { IsoDate } from './plan/types';

export type SyncedRun = { uuid: string; startedAt: string; date: IsoDate; distanceM: number; durationS: number; avgHr: number | null };
/** `sessionId` null and `freeRun` false: the runner has not answered yet. */
export type RunLog = SyncedRun & { sessionId: number | null; freeRun: boolean };

const startMs = (r: SyncedRun) => Date.parse(r.startedAt);

/** Two workouts of the same run, as two apps write them: they overlap by more than half of the shorter one. */
const sameRun = (a: SyncedRun, b: SyncedRun): boolean => {
  const overlapMs = Math.min(startMs(a) + a.durationS * 1000, startMs(b) + b.durationS * 1000) - Math.max(startMs(a), startMs(b));
  return overlapMs > Math.min(a.durationS, b.durationS) * 1000 * RUN_SYNC.sameRunOverlap;
};

/** The incoming runs to store: none already stored (by id or overlap), and one per run among the incoming ones. */
export function newRuns(stored: SyncedRun[], incoming: SyncedRun[]): SyncedRun[] {
  const ranked = [...incoming].sort((a, b) => Number(b.avgHr !== null) - Number(a.avgHr !== null) || b.distanceM - a.distanceM);
  const kept: SyncedRun[] = [];
  for (const r of ranked) {
    if (![...stored, ...kept].some((s) => s.uuid === r.uuid || sameRun(s, r))) kept.push(r);
  }
  return kept;
}

/** One suggestion per session day: the longest run, unless the runner already answered for a run of that day. Newest first. */
export function suggestMatches(sessionIds: Record<IsoDate, number>, runs: RunLog[]): RunLog[] {
  const out: RunLog[] = [];
  for (const [date, sessionId] of Object.entries(sessionIds)) {
    const day = runs.filter((r) => r.date === date);
    if (day.length === 0 || day.some((r) => r.sessionId !== null || r.freeRun)) continue;
    const longest = day.reduce((a, b) => (b.distanceM > a.distanceM ? b : a));
    out.push({ ...longest, sessionId });
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** The rows to write when the runner picks `run` for a session: the run holding it is released first; picking the held run releases it. */
export function chooseRun(runs: RunLog[], run: RunLog, sessionId: number): RunLog[] {
  const held = runs.find((r) => r.sessionId === sessionId);
  const released: RunLog[] = held ? [{ ...held, sessionId: null, freeRun: true }] : [];
  return held?.uuid === run.uuid ? released : [...released, { ...run, sessionId, freeRun: false }];
}

/** Km of every run from Monday to Sunday, matched or free, without the race; one decimal. */
export function weekRunKm(weekStart: IsoDate, runs: RunLog[], raceSessionId: number | null): number {
  const end = addDays(weekStart, 6);
  const m = runs
    .filter((r) => r.date >= weekStart && r.date <= end && (raceSessionId === null || r.sessionId !== raceSessionId))
    .reduce((sum, r) => sum + r.distanceM, 0);
  return Math.round(m / 100) / 10;
}
