import { SESSION_TEMPLATES as TPL } from '../rules';
import { addDays, sessionKm } from './dates';
import { floorTo } from './limits';
import { easyRun } from './templates';
import type { IsoDate, PlanInput, Session, Week } from './types';

/** Longest E run allowed: the long run (this week's, else the last one), else the input's longest run. */
export const easyCapKm = (longRef: Session | undefined, input: PlanInput): number =>
  TPL.easyMaxOfLongRun * (longRef ? sessionKm(longRef) : input.longestRunKm);

/**
 * E runs on `days` sharing what is left of `km` (D2t): even split rounded down to 0.5 km, at most `maxKm` each
 * (the long run); while a run would be under `minKm` (30 min, spec 7.3), drop the last one (it becomes a rest day).
 */
export const easyFill = (
  remaining: number,
  days: { date: string; strides: boolean; count?: number; durationS?: number }[],
  minKm: number,
  maxKm = Infinity,
): Session[] => {
  const runs = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let per = 0;
  while (runs.length) {
    per = floorTo(Math.min(remaining / runs.length, maxKm), TPL.easyRoundKm);
    if (per >= minKm) break;
    runs.pop();
  }
  return runs.map((r) => ({ date: r.date, kind: 'easy', steps: easyRun(per, r.strides, r.count, r.durationS) }));
};

/** Week 0 (D2d): E only, on its last days, strides from the 3rd run. */
export const buildWeek0 = ({ start, days }: { start: IsoDate; days: number }, input: PlanInput, minKm: number): Week => {
  const count = Math.min(days, Math.max(1, Math.round((input.runsPerWeek * days) / 7)));
  const km = Math.floor((input.currentKmPerWeek * days) / 7);
  const runDays = Array.from({ length: count }, (_, i) => ({
    date: addDays(start, days - count + i),
    strides: i + 1 >= TPL.week0StridesFromRun,
  }));
  const sessions = easyFill(km, runDays, minKm, easyCapKm(undefined, input));
  return { index: 0, phase: 'pre', start, days, km, recovery: false, taper: false, sessions };
};

