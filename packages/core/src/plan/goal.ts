import { RACE_DISTANCE_M } from '../distances';
import { pacesForVdot } from '../paces';
import { GOAL_GAP, HM_RUNS, LONG_RUN, MINIMUMS } from '../rules';
import { floorTo, minEasyRunKm } from './limits';
import { raceTimeForVdot, vdotFromResult } from '../vdot';
import { raceCalendar } from './hm/calendar';
import type { Plan, PlanInput } from './types';

export type GoalLabel = 'conservative' | 'achievable' | 'ambitious' | 'unrealistic';

/**
 * Noise of the VDOT ↔ time round trip (raceTimeForVdot bisects to 0.1 s ≈ 4e-4 VDOT for an HM); a goal on a
 * threshold keeps the lower label. 1 s of goal time is ≥ 1e-3 VDOT, so whole-second inputs are not affected.
 */
const VDOT_EPS = 1e-3;

/**
 * Goal label from `gap = VDOT_goal − VDOT_now` against N/6 and N/4 (× 1.5 below VDOT 40). An unrealistic goal
 * gets the time at VDOT_now + the achievable threshold (spec 7.4), in whole seconds rounded up: down is a harder goal.
 */
export const goalCheck = (input: PlanInput, n: number): { label: GoalLabel; suggestedTimeS?: number } => {
  const distanceM = RACE_DISTANCE_M[input.goal];
  const gap = vdotFromResult(distanceM, input.goalTimeS) - input.vdot;
  const factor = input.vdot < GOAL_GAP.lowVdot ? GOAL_GAP.lowVdotFactor : 1;
  const achievable = (n / GOAL_GAP.achievableDivisor) * factor;
  const ambitious = (n / GOAL_GAP.ambitiousDivisor) * factor;
  if (gap <= VDOT_EPS) return { label: 'conservative' };
  if (gap <= achievable + VDOT_EPS) return { label: 'achievable' };
  if (gap <= ambitious + VDOT_EPS) return { label: 'ambitious' };
  return { label: 'unrealistic', suggestedTimeS: Math.ceil(raceTimeForVdot(distanceM, input.vdot + achievable)) };
};

/**
 * Lowest HM km/week a plan can be built from (owner 2026-12-14, review C1 option c): the week-23 long run
 * (25% of 85% of the peak, the peak ≥ today's km) must last the 30-min E minimum at E slow, else E runs (≤ the long
 * run) are all dropped. Never below MINIMUMS.HM.blockKm.
 */
export const hmBlockKm = (vdot: number): number =>
  Math.max(MINIMUMS.HM.blockKm, Math.ceil(minEasyRunKm(pacesForVdot(vdot).E.slow) / (LONG_RUN.hm.maxShare * HM_RUNS.week23Share) - 1e-9));

export type MinimumCheck = {
  block: ('hmKmTooLow' | 'hmLongRunTooShort' | 'fmKmTooLow')[];
  warn: ('lowKm' | 'lowPeak' | 'shortLongRun' | 'threeRuns' | 'hmFewRuns' | 'hmNoPhaseI')[];
  /** FM below the warn line: a "finish" goal, not a "time" goal. */
  finishGoal: boolean;
  /** FM with peak < 60 km: VDOT from shorter races often over-predicts the marathon. */
  fmOverPredicts: boolean;
};

/** Block and warn minimums (spec 7.4). With `plan = null` only the input rules run (the form blocks before generating). */
export const checkMinimums = (input: PlanInput, plan: Plan | null): MinimumCheck => {
  const km = input.currentKmPerWeek;
  const block: MinimumCheck['block'] = [];
  const warn: MinimumCheck['warn'] = [];
  if (input.goal === 'HM') {
    const m = MINIMUMS.HM;
    if (km < hmBlockKm(input.vdot)) block.push('hmKmTooLow');
    // The first long runs are ≤ 110% of the longest run; under 30 min of E every E run (≤ the long run) drops (owner 2026-12-14).
    const firstLong = floorTo(LONG_RUN.maxOfRecentLongest * input.longestRunKm, LONG_RUN.roundKm);
    if (firstLong < minEasyRunKm(pacesForVdot(input.vdot).E.slow)) block.push('hmLongRunTooShort');
    if (km < m.warnKm) warn.push('lowKm');
    if (plan && plan.peakKm < m.warnPeakKm) warn.push('lowPeak');
    if (plan && plan.maxLongRunKm < m.warnLongRunKm) warn.push('shortLongRun');
    if (input.runsPerWeek < m.fewRunsBelow) warn.push('hmFewRuns');
    const n = raceCalendar(input.today, input.raceDate).weeks.length;
    const consistent = (m.noPhaseIConsistent as readonly string[]).includes(input.consistentWeeks ?? '<4'); // missing = least fit (owner 2026-12-15, D5e)
    if (n <= m.noPhaseIMaxWeeks && !(input.runsPerWeek >= m.noPhaseIRuns && km >= m.noPhaseIKm && consistent)) warn.push('hmNoPhaseI');
    return { block, warn, finishGoal: false, fmOverPredicts: false };
  }
  const m = MINIMUMS.FM;
  if (km < m.blockKm) block.push('fmKmTooLow');
  if (km < m.warnKm) warn.push('lowKm');
  if (plan && plan.peakKm < m.warnPeakKm) warn.push('lowPeak');
  if (plan && plan.maxLongRunKm < m.warnLongRunKm) warn.push('shortLongRun');
  if (input.runsPerWeek <= m.warnRuns) warn.push('threeRuns');
  return { block, warn, finishGoal: warn.length > 0, fmOverPredicts: plan !== null && plan.peakKm < GOAL_GAP.fmOverPredictPeakKm };
};
