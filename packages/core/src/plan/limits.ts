import { EASY, LONG_RUN, QUALITY_LIMITS, REP_CAPS } from '../rules';
import { daysBetween, sessionKm } from './dates';
import type { FmPlanId, Goal, IsoDate, Plan, PlanInput, Session, Week } from './types';

/** Float tolerance for km and seconds sums: a value equal to a limit stays within it. */
export const KM_EPS = 1e-6;


/** Round `km` down to a multiple of `step`; 1e-9 keeps 2.9999999 (float error) from dropping a whole step. */
export const floorTo = (km: number, step: number) => Math.floor(km / step + 1e-9) * step;

/** Whole km of a week's sessions without the race: the week km shown on screen (spec 6, D5k). `week.km` is the planned budget. */
export const weekSessionsKm = (week: Pick<Week, 'sessions'>): number =>
  floorTo(week.sessions.filter((s) => s.kind !== 'race').reduce((sum, s) => sum + sessionKm(s), 0), 1);

/** Training weeks of a plan: week 0 (the leftover days before week 1) is not counted. */
export const trainingWeekCount = ({ weeks }: Pick<Plan, 'weeks'>): number => weeks.filter((w) => w.index > 0).length;

/** Km covered in `minutes` at `paceSecPerKm`, rounded up to 0.5 km. */
export const kmForMinutes = (minutes: number, paceSecPerKm: number): number =>
  Math.ceil((minutes * 60) / paceSecPerKm / EASY.roundKm - 1e-9) * EASY.roundKm;

/** Minutes to cover `km` at `paceSecPerKm`, rounded to the minute (inverse of `kmForMinutes`). */
export const minutesForKm = (km: number, paceSecPerKm: number): number => Math.round((km * paceSecPerKm) / 60);

/** Shortest E run (spec 7.3): 30 min at the slow E pace, rounded up to 0.5 km. */
export const minEasyRunKm = (eSlowSecPerKm: number): number => kmForMinutes(EASY.minMinutes, eSlowSecPerKm);

/** I rep 1000 m, or 400 m when 1000 m takes over 5 min; R rep 400 m, or 200 m when 400 m takes over 2 min (spec 7.3). */
export const repLengthM = (zone: 'I' | 'R', paceSecPerKm: number): number => {
  const cap = REP_CAPS[zone];
  return (cap.longM / 1000) * paceSecPerKm > cap.maxS ? cap.shortM : cap.longM;
};

/** 110% of the longest recent run [OTHER, Frandsen et al.], rounded down to 0.5 km (D2h). */
export const recentLongCapKm = (longestRecentKm: number): number => floorTo(LONG_RUN.maxOfRecentLongest * longestRecentKm, LONG_RUN.roundKm);

/** Longest allowed long run of a week (spec 7.3), rounded down to 0.5 km (D2h). `fmPlan`: one that prints its long runs has the 150 min only (owner 2026-12-20). HM has no 110% rule: `longestRecentKm` is not used. */
export const longRunKm = ({ goal, fmPlan, weekKm, eSlowSecPerKm, longestRecentKm, hmPhaseI }: { goal: Goal; fmPlan?: FmPlanId; weekKm: number; eSlowSecPerKm: number; longestRecentKm: number; hmPhaseI?: boolean }): number => {
  const byTime = (LONG_RUN.maxMinutes * 60) / eSlowSecPerKm;
  if (fmPlan && LONG_RUN.printedPlans.includes(fmPlan)) return floorTo(byTime, LONG_RUN.roundKm);
  if (goal === 'HM') {
    const { maxShare, maxMinutes, phaseIMaxMinutes } = LONG_RUN.hm;
    return floorTo(Math.min(maxShare * weekKm, ((hmPhaseI ? phaseIMaxMinutes : maxMinutes) * 60) / eSlowSecPerKm), LONG_RUN.roundKm);
  }
  const share = weekKm < LONG_RUN.splitWeekKm ? LONG_RUN.maxShareBelowSplit * weekKm : Math.min(LONG_RUN.maxShareFromSplit * weekKm, byTime);
  return Math.min(floorTo(share, LONG_RUN.roundKm), recentLongCapKm(longestRecentKm));
};

/**
 * Longest run of the 6 weeks before `date` (spec 7.3): earlier long runs, plus the input's longest run while
 * `date` is within 6 weeks of today; the input's run alone when there is none.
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
    const { share, maxKm, maxMinutes, belowSplitShare, splitWeekKm } = QUALITY_LIMITS.M;
    const byWeek = weekKm < splitWeekKm ? belowSplitShare * weekKm : Math.min(share * weekKm, maxKm);
    return Math.min(byWeek, (maxMinutes * 60) / paceSecPerKm);
  }
  if (zone === 'T') return Math.min(QUALITY_LIMITS.T.share * weekKm, QUALITY_LIMITS.T.maxKm);
  const { share, maxKm } = QUALITY_LIMITS[zone];
  return Math.min(share * weekKm, maxKm);
};
