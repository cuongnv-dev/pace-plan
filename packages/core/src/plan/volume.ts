import { HM_VOLUME, VOLUME } from '../rules';
import type { RunsPerWeek } from './types';

/** FM runs a week as the FM tables index them; 7 (HM only) never passes validatePlanInput. */
export const fmRuns = (runs: RunsPerWeek): Exclude<RunsPerWeek, 7> => (runs === 7 ? 6 : runs);

/**
 * Staircase level of week `week` (1-based): one step every 4 weeks, whole km (spec 7.3). The runs/week cap only limits
 * growth: a runner above it keeps their km (owner Q-a1, 2026-12-14).
 */
export const levelAt = (currentKm: number, runs: RunsPerWeek, week: number): number => {
  const cap = VOLUME.peakCapKm[fmRuns(runs)];
  let level = Math.floor(currentKm);
  const steps = Math.floor((week - 1) / VOLUME.stepEveryWeeks);
  for (let i = 0; i < steps; i++) {
    const step = Math.min(VOLUME.stepKmPerRun * runs, VOLUME.stepMaxKm, VOLUME.stepMaxFraction * level);
    // Whole km at every step (D2b).
    level = Math.floor(Math.max(level, Math.min(level + step, cap)));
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
