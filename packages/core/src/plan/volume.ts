import { HM_VOLUME, TAPER, VOLUME } from '../rules';
import type { PhaseLengths } from './phases';
import type { Goal, RunsPerWeek } from './types';

/** Staircase level of week `week` (1-based): one step every 4 weeks, capped by runs/week, whole km (spec 7.3). */
export const levelAt = (currentKm: number, runs: RunsPerWeek, week: number): number => {
  const cap = VOLUME.peakCapKm[runs];
  let level = Math.floor(Math.min(currentKm, cap));
  const steps = Math.floor((week - 1) / VOLUME.stepEveryWeeks);
  for (let i = 0; i < steps; i++) {
    const step = Math.min(VOLUME.stepKmPerRun * runs, VOLUME.stepMaxKm, VOLUME.stepMaxFraction * level);
    // Whole km at every step (D2b).
    level = Math.floor(Math.min(level + step, cap));
  }
  return level;
};

/** HM level of week `week` (1-based): the runner's km, stepped only from ≤ 80 km, ≤ 129 km (HM_VOLUME). */
export const hmLevelAt = (currentKm: number, runs: RunsPerWeek, week: number): number => {
  let level = Math.floor(currentKm);
  if (currentKm > HM_VOLUME.stepMaxStartKm) return level;
  for (let i = 0; i < Math.floor((week - 1) / VOLUME.stepEveryWeeks); i++) {
    level = Math.floor(Math.min(level + Math.min(VOLUME.stepKmPerRun * runs, VOLUME.stepMaxKm), HM_VOLUME.maxKm));
  }
  return level;
};

/** Peak week km: the staircase level at the end of Phase III, capped by runs/week (spec 7.3, floored per D2b). */
export const peakKm = (currentKm: number, runsPerWeek: RunsPerWeek, weeksBeforeIV: number): number =>
  levelAt(currentKm, runsPerWeek, weeksBeforeIV);

export type WeeklyKmArgs = {
  currentKm: number;
  runsPerWeek: RunsPerWeek;
  goal: Goal;
  lengths: PhaseLengths;
  /** Days in weeks 1..N; a short week 1 is a partial week and is scaled. */
  weekDays: number[];
};

/**
 * Km of weeks 1..N (index 0 = week 1): staircase through Phase III, peak held in Phase IV, taper at the
 * end (spec 7.3, D2b/c). Recovery weeks keep their km (D2y).
 */
export const weeklyKm = ({ currentKm, runsPerWeek, goal, lengths, weekDays }: WeeklyKmArgs): number[] => {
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
    km.push(Math.floor(value));
  }
  return km;
};
