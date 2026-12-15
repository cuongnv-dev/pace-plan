import { RACE_RECOVERY } from '../rules';
import { daysBetween, sessionKm } from './dates';
import { easyRun } from './templates';
import type { IsoDate, Week } from './types';

/**
 * After a race, 1 E day per 3 km raced (rounded up) before the next Q: those Q become E runs of the same km,
 * and a long run with M (it counts as a Q) loses its M. Kept for user-added races (spec 7.3, backlog UI).
 */
export const applyPostRaceRecovery = (weeks: Week[], raceDate: IsoDate, distanceM: number): Week[] => {
  const recoveryDays = Math.ceil(distanceM / 1000 / RACE_RECOVERY.kmPerEasyDay);
  return weeks.map((w) => ({
    ...w,
    sessions: w.sessions.map((s) => {
      const after = daysBetween(raceDate, s.date);
      if (after < 1 || after > recoveryDays) return s;
      if (s.kind === 'quality') return { date: s.date, kind: 'easy' as const, steps: easyRun(sessionKm(s), false) };
      if (s.kind === 'long' && s.steps.some((st) => st.zone === 'M')) return { ...s, steps: easyRun(sessionKm(s), false) };
      return s;
    }),
  }));
};
