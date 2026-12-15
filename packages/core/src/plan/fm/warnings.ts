import { pacesForVdot } from '../../paces';
import { QUALITY_LIMITS } from '../../rules';
import { zoneKm } from '../dates';
import { KM_EPS } from '../limits';
import type { Plan } from '../types';

/** Some session holds more M than the book's general M limit: 29 km and 110 min at the week's M pace (D19). */
export const mOverCap = (plan: Plan): boolean => {
  const { maxKm, maxMinutes } = QUALITY_LIMITS.M;
  return plan.weeks.some((w) => {
    if (w.vdot === undefined) return false; // week 0: E only
    const cap = Math.min(maxKm, (maxMinutes * 60) / pacesForVdot(w.vdot).M);
    return w.sessions.some((s) => zoneKm(s, 'M') > cap + KM_EPS);
  });
};
