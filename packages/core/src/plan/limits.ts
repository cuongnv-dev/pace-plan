import { LONG_RUN, QUALITY_LIMITS } from '../rules';
import { daysBetween, sessionKm } from './dates';
import type { IsoDate, PlanInput, Session } from './types';

/** Float tolerance for km and seconds sums: a value equal to a limit stays within it. */
export const KM_EPS = 1e-6;

/** True when `tKm` at `tPaceSecPerKm` runs longer than the split-T limit (spec 7.3, ⚠ 30 min). */
export const overSplitT = (tKm: number, tPaceSecPerKm: number): boolean =>
  tKm * tPaceSecPerKm > QUALITY_LIMITS.T.maxSplitMinutes * 60 + KM_EPS;

/** Round `km` down to a multiple of `step`; 1e-9 keeps 2.9999999 (float error) from dropping a whole step. */
export const floorTo = (km: number, step: number) => Math.floor(km / step + 1e-9) * step;

/** Longest allowed long run of a week (spec 7.3), rounded down to 0.5 km (D2h). */
export const longRunKm = ({ weekKm, eSlowSecPerKm, longestRecentKm }: { weekKm: number; eSlowSecPerKm: number; longestRecentKm: number }): number => {
  const share =
    weekKm < LONG_RUN.splitWeekKm
      ? LONG_RUN.maxShareBelowSplit * weekKm
      : Math.min(LONG_RUN.maxShareFromSplit * weekKm, (LONG_RUN.maxMinutes * 60) / eSlowSecPerKm);
  return floorTo(Math.min(share, LONG_RUN.maxOfRecentLongest * longestRecentKm), LONG_RUN.roundKm);
};

/**
 * Longest run of the 30 days before `date` (spec 7.3): earlier long runs, plus the input's longest run while
 * `date` is within 30 days of today; the input's run alone when there is none.
 */
export const longestRecentKm = (longRuns: Session[], date: IsoDate, input: Pick<PlanInput, 'today' | 'longestRunKm'>): number => {
  const recent = longRuns
    .filter((s) => daysBetween(s.date, date) > 0 && daysBetween(s.date, date) <= LONG_RUN.recentDays)
    .map(sessionKm);
  if (daysBetween(input.today, date) <= LONG_RUN.recentDays) recent.push(input.longestRunKm);
  return recent.length ? Math.max(...recent) : input.longestRunKm;
};

/** Fast km allowed in one session of `zone` for a week of `weekKm` (spec 7.3 quality limits), before any floor. */
export const zoneLimitKm = (zone: 'M' | 'T' | 'I' | 'R', weekKm: number, paceSecPerKm: number): number => {
  if (zone === 'M') {
    const { share, maxKm, maxMinutes } = QUALITY_LIMITS.M;
    return Math.min(share * weekKm, maxKm, (maxMinutes * 60) / paceSecPerKm);
  }
  if (zone === 'T') return QUALITY_LIMITS.T.share * weekKm;
  const { share, maxKm } = QUALITY_LIMITS[zone];
  return Math.min(share * weekKm, maxKm);
};

/** Fast km for a quality session of `zone` (spec 7.3); null below the T/I/R floor (M has none). */
export const qualityFastKm = (zone: 'M' | 'T' | 'I' | 'R', weekKm: number, paceSecPerKm: number): number | null => {
  const km = zoneLimitKm(zone, weekKm, paceSecPerKm);
  return zone !== 'M' && km < QUALITY_LIMITS.floorKm[zone] ? null : km;
};
