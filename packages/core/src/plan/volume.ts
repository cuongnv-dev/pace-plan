import { TAPER, VOLUME } from '../rules';
import type { PhaseLengths } from './phases';
import type { Goal, RunsPerWeek } from './types';

/** Staircase level of week `week` (1-based): one step every 3 weeks, capped by runs/week, whole km (spec 7.3). */
const levelAt = (currentKm: number, runs: RunsPerWeek, week: number): number => {
  const cap = VOLUME.peakCapKm[runs];
  let level = Math.floor(Math.min(currentKm, cap));
  const steps = Math.floor((week - 1) / VOLUME.stepEveryWeeks);
  for (let i = 0; i < steps; i++) {
    const step = Math.min(VOLUME.stepKmPerRun * runs, VOLUME.stepMaxKm, VOLUME.stepMaxFraction * level);
    // Whole km at every step (D2b), so the shown weeks also keep the 10% rule.
    level = Math.floor(Math.min(level + step, cap));
  }
  return level;
};

/** Peak week km: the staircase level at the end of Phase III, capped by runs/week (spec 7.3, floored per D2b). */
export const peakKm = (currentKm: number, runsPerWeek: RunsPerWeek, weeksBeforeIV: number): number =>
  Math.floor(levelAt(currentKm, runsPerWeek, weeksBeforeIV));

export type WeeklyKmArgs = {
  currentKm: number;
  runsPerWeek: RunsPerWeek;
  goal: Goal;
  lengths: PhaseLengths;
  /** Days in weeks 1..N; a short week 1 is a partial week and is scaled. */
  weekDays: number[];
  /** 1-based week of the mid-plan test, if any. */
  testWeek: number | null;
};

/**
 * Km of weeks 1..N (index 0 = week 1): staircase through Phase III, peak held in Phase IV, taper at the
 * end, test week at 80% of the week before (spec 7.3, D2b/c/f). Recovery weeks keep their km (D2y).
 */
export const weeklyKm = ({ currentKm, runsPerWeek, goal, lengths, weekDays, testWeek }: WeeklyKmArgs): number[] => {
  const n = weekDays.length;
  const beforeIV = lengths.I + lengths.II + lengths.III;
  const peak = peakKm(currentKm, runsPerWeek, beforeIV);
  const taperPct = TAPER.percent[goal].slice(-lengths.taper);
  const firstWeekDays = weekDays[0] ?? 7;

  const km: number[] = [];
  for (let week = 1; week <= n; week++) {
    const fromEnd = n - week; // 0 = race week
    let value: number;
    if (fromEnd < lengths.taper) value = (taperPct[taperPct.length - 1 - fromEnd] ?? 1) * peak;
    else if (week > beforeIV) value = peak;
    else value = levelAt(currentKm, runsPerWeek, week);
    const days = week === 1 ? firstWeekDays : week === n ? (weekDays[n - 1] ?? 7) : 7;
    if (days < 7) value = (value * days) / 7; // partial week 1 or a race week ending before Sunday
    if (week === testWeek && week > 1) value = VOLUME.testWeekFraction * (km[week - 2] ?? value);
    km.push(Math.floor(value));
  }
  return km;
};
