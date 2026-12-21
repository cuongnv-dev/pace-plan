import { RUN_SYNC } from './rules';
import { addDays } from './plan/dates';
import type { IsoDate } from './plan/types';

export type SyncedRun = { uuid: string; startedAt: string; date: IsoDate; distanceM: number; durationS: number; /** Null when the end is not known (a run stored before it was read). */ endedAt: string | null; avgHr: number | null };
/** `sessionId` null and `freeRun` false: no session yet, and the runner has not said there is none. */
export type RunLog = SyncedRun & { sessionId: number | null; freeRun: boolean };

type Span = { startMs: number; endMs: number };
/** `durationS` leaves pauses out, so the end comes from `endedAt` when it is known. */
const spanOf = (r: SyncedRun): Span => {
  const startMs = Date.parse(r.startedAt);
  return { startMs, endMs: r.endedAt === null ? startMs + r.durationS * 1000 : Date.parse(r.endedAt) };
};
const lengthMs = ({ startMs, endMs }: Span) => endMs - startMs;

/** Two workouts of the same run, as two apps write them: they overlap by more than half of the shorter one. */
const sameRun = (a: Span, b: Span): boolean => {
  const overlapMs = Math.min(a.endMs, b.endMs) - Math.max(a.startMs, b.startMs);
  return overlapMs > Math.min(lengthMs(a), lengthMs(b)) * RUN_SYNC.sameRunOverlap;
};
/** Of two copies of one run, this one always stays. By km: a watch stopped late has a longer time, not a more complete run. */
const muchLonger = (a: SyncedRun, b: SyncedRun): boolean => a.distanceM > b.distanceM * RUN_SYNC.longerCopy;

/**
 * One run per copy (spec 7.6): `added` are the incoming runs to store, `replaced` the stored ones that a much longer copy
 * takes the place of. Else a stored run stays; among new ones, the one with a heart rate, then the longer one. The same
 * runs read again change nothing.
 */
export function newRuns<S extends SyncedRun>(stored: S[], incoming: SyncedRun[]): { added: SyncedRun[]; replaced: S[] } {
  const ids = new Set(stored.map((r) => r.uuid));
  const ranked = incoming
    .filter((r) => !ids.has(r.uuid))
    .sort((a, b) => Number(b.avgHr !== null) - Number(a.avgHr !== null) || b.distanceM - a.distanceM);
  let left = [...stored, ...ranked].map((run) => ({ run, isStored: ids.has(run.uuid), ...spanOf(run) }));
  const kept = new Set<SyncedRun>();
  const added: SyncedRun[] = [];
  while (left.length) {
    // The first run without a much longer copy; the run with the most km never has one, so there always is a first.
    const best = left.find((r) => !left.some((l) => sameRun(l, r) && muchLonger(l.run, r.run))) as (typeof left)[number];
    kept.add(best.run);
    if (!best.isStored) added.push(best.run);
    left = left.filter((r) => {
      if (r.run.uuid === best.run.uuid) return false;
      if (!sameRun(best, r)) return true;
      return best.isStored && r.isStored && !muchLonger(best.run, r.run); // two stored ones of about the same length both stay
    });
  }
  return { added, replaced: stored.filter((r) => !kept.has(r)) };
}

/**
 * The added runs with the runner's answers: one that is the same run as a deleted one (an app wrote it again) takes its
 * `sessionId` and `freeRun`. Each answer goes to one run, because a session holds one run.
 */
export function keepAnswers(deleted: RunLog[], added: SyncedRun[]): RunLog[] {
  // A pick wins over a release, whatever the order.
  const answered = [...deleted.filter((r) => r.sessionId !== null), ...deleted.filter((r) => r.sessionId === null && r.freeRun)];
  return added.map((r) => {
    const i = answered.findIndex((d) => sameRun(spanOf(d), spanOf(r)));
    const [from] = i === -1 ? [] : answered.splice(i, 1);
    return { ...r, sessionId: from?.sessionId ?? null, freeRun: from?.freeRun ?? false };
  });
}

/** The runs with the only run of a session's day tied to it. An answered run stays as it is; several runs wait for the runner's choice. A very short run is not tied and not counted. */
export function matchSingleRuns(sessionIds: Record<IsoDate, number>, runs: RunLog[]): RunLog[] {
  const counts = (r: RunLog) => r.distanceM >= RUN_SYNC.minTiedM;
  const perDay = new Map<IsoDate, number>();
  for (const r of runs.filter(counts)) perDay.set(r.date, (perDay.get(r.date) ?? 0) + 1);
  const taken = new Set(runs.map((r) => r.sessionId)); // the runner may have picked the very short one
  return runs.map((r) => {
    const id = sessionIds[r.date] ?? null;
    const alone = counts(r) && perDay.get(r.date) === 1;
    return r.sessionId === null && !r.freeRun && alone && !taken.has(id) ? { ...r, sessionId: id } : r;
  });
}

/** The rows to write when the runner picks `run` for a session: the run holding it is let go first, open to be tied by itself again; picking the held run releases it for good (`freeRun`). */
export function chooseRun(runs: RunLog[], run: RunLog, sessionId: number): RunLog[] {
  const held = runs.find((r) => r.sessionId === sessionId);
  if (held?.uuid === run.uuid) return [{ ...held, sessionId: null, freeRun: true }];
  return [...(held ? [{ ...held, sessionId: null, freeRun: false }] : []), { ...run, sessionId, freeRun: false }];
}

/**
 * Km of every run from Monday to Sunday, matched or free, without the race, not rounded. `races`: the race session of a
 * day. Until a run is tied to it, no run of that day counts, released ones included: one of them may be the race.
 */
export function weekRunKm(weekStart: IsoDate, runs: RunLog[], races: Record<IsoDate, number>): number {
  const end = addDays(weekStart, 6);
  const raceIds = Object.values(races);
  const isRace = (r: RunLog) => r.sessionId !== null && raceIds.includes(r.sessionId);
  const mayBeRace = (r: RunLog) => r.sessionId === null && races[r.date] !== undefined && !runs.some((o) => o.sessionId === races[r.date]);
  const m = runs
    .filter((r) => r.date >= weekStart && r.date <= end && !isRace(r) && !mayBeRace(r))
    .reduce((sum, r) => sum + r.distanceM, 0);
  return m / 1000;
}
