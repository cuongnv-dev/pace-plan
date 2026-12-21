import { pacesForVdot } from '../../paces';
import { QUALITY_LIMITS } from '../../rules';
import { sessionKm, zoneKm } from '../dates';
import { KM_EPS, minEasyRunKm } from '../limits';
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

/**
 * Some full week (not a first week under 7 days, not the race week) holds only its two hard sessions, as they leave less km than an
 * E run needs (spec 7.4, owner 2026-12-21). Two runs for another reason are not meant: the warning names this one.
 */
export const hasTwoRunWeek = (plan: Plan): boolean =>
  plan.weeks.some(({ days, km, vdot, sessions }) =>
    days === 7 && vdot !== undefined && sessions.length === 2 && sessions.every((s) => s.kind !== 'easy')
    && km - sessions.reduce((a, s) => a + sessionKm(s), 0) < minEasyRunKm(pacesForVdot(vdot).E.slow));
