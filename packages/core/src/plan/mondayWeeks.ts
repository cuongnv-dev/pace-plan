import { addDays, daysBetween, sessionKm, weekday } from './dates';
import { weekSessionsKm } from './limits';
import type { IsoDate, Plan, Session } from './types';

/** A Mon–Sun week of a plan. `tag`: the training weeks that hold at least half of its plan days; taper wins. */
export type MondayWeek = { index: number; start: IsoDate; sessions: Session[]; tag: 'taper' | 'recovery' | null };

/** First and last day of a plan. */
export const planDays = ({ weeks, raceDate }: Plan): { first: IsoDate; last: IsoDate } => ({ first: weeks[0]?.start ?? raceDate, last: raceDate });

/**
 * The plan as calendar weeks, 1..N, for the screens only (owner 2026-12-16). Training weeks keep their own start day
 * (spec 7.3): every limit and pace still comes from them, so no session moves.
 */
export const mondayWeeks = (plan: Plan): MondayWeek[] => {
  const { first, last } = planDays(plan);
  const monday = addDays(first, -weekday(first));
  const sessions = plan.weeks.flatMap((w) => w.sessions);
  return Array.from({ length: Math.floor(daysBetween(monday, last) / 7) + 1 }, (_, i) => {
    const start = addDays(monday, 7 * i);
    const end = addDays(start, 6);
    // Days this calendar week shares with the training weeks that pass `test`.
    const shared = (test: (w: Plan['weeks'][number]) => boolean) =>
      plan.weeks.filter(test).reduce((sum, w) => {
        const from = w.start > start ? w.start : start;
        const weekEnd = addDays(w.start, w.days - 1);
        return sum + Math.max(0, daysBetween(from, weekEnd < end ? weekEnd : end) + 1);
      }, 0);
    const half = shared(() => true) / 2;
    return {
      index: i + 1,
      start,
      sessions: sessions.filter((s) => s.date >= start && s.date <= end),
      tag: shared((w) => w.taper) >= half ? 'taper' : shared((w) => w.recovery) >= half ? 'recovery' : null,
    };
  });
};

/**
 * What the screens say about a plan's size, the race left out (D5k): calendar weeks, the highest week and the total of the week km on screen,
 * and the longest run of any kind (a quality session is often longer than `maxLongRunKm`, the `long` kind only).
 */
export type PlanVolume = { weeks: number; peakKm: number; totalKm: number; longestKm: number };
export const planVolume = (plan: Plan): PlanVolume => {
  const weeks = mondayWeeks(plan);
  const sessions = plan.weeks.flatMap((w) => w.sessions).filter((s) => s.kind !== 'race');
  const km = weeks.map(weekSessionsKm);
  return {
    weeks: weeks.length,
    peakKm: Math.max(...km),
    totalKm: km.reduce((a, b) => a + b, 0),
    longestKm: Math.max(0, ...sessions.map(sessionKm)),
  };
};
