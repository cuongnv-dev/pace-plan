import { DAY_PATTERN, MID_TEST } from '../rules';
import { daysBetween, sessionKm } from './dates';
import { easyRun, longRun } from './templates';
import type { Goal, IsoDate, Week, Weekday } from './types';

const shift = (day: Weekday, offset: number) => ((day + offset) % 7) as Weekday;

/**
 * Days of a week as offsets from the long-run day (D2r): Q at long+2 and long+4 (one Q: long+3);
 * rest days taken in DAY_PATTERN.restOrder until `runsPerWeek` runs remain; the others are E.
 */
export const weekPattern = (longRunDay: Weekday, runsPerWeek: number, qCount: 0 | 1 | 2): { long: Weekday; q: Weekday[]; easy: Weekday[] } => {
  const offsets = qCount === 2 ? DAY_PATTERN.twoQ : qCount === 1 ? DAY_PATTERN.oneQ : [];
  const q = offsets.map((o) => shift(longRunDay, o)).sort((a, b) => a - b);
  const rest = DAY_PATTERN.restOrder
    .map((o) => shift(longRunDay, o))
    .filter((d) => !q.includes(d))
    .slice(0, 7 - runsPerWeek);
  const easy = ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).filter((d) => d !== longRunDay && !q.includes(d) && !rest.includes(d));
  return { long: longRunDay, q, easy };
};

/** Mid-plan test week and distance (spec 7.3, D2w, D2x). The minimum week wins over the latest-week bounds. */
export const midPlanTest = (goal: Goal, n: number): { week: number; distanceM: number } => {
  // FM under 14 weeks follows the HM bound (owner 2026-12-12); only the half-marathon test needs 6 weeks.
  const latest = n - (goal === 'FM' && n >= MID_TEST.fmHalfTestMinN ? MID_TEST.fmWeeksBeforeRace : MID_TEST.weeksBeforeRace);
  const week = Math.max(MID_TEST.minWeek, Math.min(Math.round(n * MID_TEST.weekFraction), latest));
  const distanceM = goal === 'HM' ? MID_TEST.distanceM.HM : n >= MID_TEST.fmHalfTestMinN ? MID_TEST.distanceM.fmLong : MID_TEST.distanceM.fmShort;
  return { week, distanceM };
};

/**
 * After the test, 1 E day per 3 km raced (rounded up) before the next Q: those Q become E runs of the same km,
 * and an FM long run with M (it counts as a Q) loses its M.
 */
export const applyPostTestRecovery = (weeks: Week[], testDate: IsoDate, distanceM: number): Week[] => {
  const recoveryDays = Math.ceil(distanceM / 1000 / MID_TEST.kmPerRecoveryDay);
  return weeks.map((w) => ({
    ...w,
    sessions: w.sessions.map((s) => {
      const after = daysBetween(testDate, s.date);
      if (after < 1 || after > recoveryDays) return s;
      if (s.kind === 'quality') return { date: s.date, kind: 'easy' as const, steps: easyRun(sessionKm(s), false) };
      if (s.kind === 'long' && s.steps.some((st) => st.zone === 'M')) return { ...s, steps: longRun(sessionKm(s), {}) };
      return s;
    }),
  }));
};
