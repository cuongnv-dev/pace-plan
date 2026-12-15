import { PLAN_INPUT_LIMITS, PLAN_WEEKS, RESULT_LIMITS, VDOT_LIMITS } from '../rules';
import { assertIsoDate, daysBetween } from './dates';
import { pacesForVdot } from '../paces';
import { floorTo, minutesForKm } from './limits';
import type { PlanInput } from './types';

export type PlanInputError =
  | 'raceTooSoon'
  | 'raceTooFar'
  | 'cannotRun5k'
  | 'kmOutOfRange'
  | 'longestRunOutOfRange'
  | 'longestRunMin'
  | 'goalTimeOutOfRange'
  | 'vdotOutOfRange'
  | 'runsOutOfRange';

const within = (n: number, { min, max }: { min: number; max: number }) => n >= min && n <= max;

/** Every reason the create-plan input is rejected (spec 7.2, D2v); empty when it is valid. */
export const validatePlanInput = (input: PlanInput): PlanInputError[] => {
  const errors: PlanInputError[] = [];
  const daysOut = daysBetween(assertIsoDate(input.today), assertIsoDate(input.raceDate));
  if (daysOut < PLAN_WEEKS.minDaysOut) errors.push('raceTooSoon');
  if (daysOut > PLAN_WEEKS.maxDaysOut) errors.push('raceTooFar');
  if (!input.canRun5k) errors.push('cannotRun5k');
  if (!within(input.currentKmPerWeek, PLAN_INPUT_LIMITS.kmPerWeek)) errors.push('kmOutOfRange');
  if (!within(input.longestRunKm, PLAN_INPUT_LIMITS.longestRunKm) || input.longestRunKm > input.currentKmPerWeek) {
    errors.push('longestRunOutOfRange');
  }
  if (!within(input.goalTimeS, { min: RESULT_LIMITS.minDurationS, max: RESULT_LIMITS.maxDurationS })) {
    errors.push('goalTimeOutOfRange');
  }
  if (!within(input.vdot, VDOT_LIMITS)) errors.push('vdotOutOfRange');
  if (!Number.isInteger(input.runsPerWeek) || !within(input.runsPerWeek, PLAN_INPUT_LIMITS.runsPerWeek)) {
    errors.push('runsOutOfRange');
  }
  return errors;
};

/** Create-plan draft: the runner gave the longest run in km or in minutes, one of the two. */
export type PlanInputDraft = Omit<PlanInput, 'longestRunKm'> & { longestRunKm?: number };

/** Fills the missing one of `longestRunKm` / `longestRunMin` at the E slow pace of `vdot` (Q-e1); km floored to 0.5. */
export const completeLongestRun = (draft: PlanInputDraft): PlanInput => {
  const slow = pacesForVdot(draft.vdot).E.slow;
  const { longestRunKm: km, longestRunMin: min } = draft;
  if (km !== undefined) return { ...draft, longestRunKm: km, longestRunMin: minutesForKm(km, slow) }; // km wins
  if (min === undefined) throw new RangeError('longestRunKm or longestRunMin is required');
  return { ...draft, longestRunKm: floorTo((min * 60) / slow, 0.5), longestRunMin: min };
};

/**
 * Bounds apply to the field the runner entered (km wins when both are given). A derived minutes value is not
 * checked; a derived km must be within the km bounds, and is then reported as 'longestRunMin'. Run before `completeLongestRun`.
 */
export const validateLongestRunDraft = (draft: PlanInputDraft): 'longestRunOutOfRange' | 'longestRunMin' | null => {
  if (draft.longestRunKm !== undefined) return within(draft.longestRunKm, PLAN_INPUT_LIMITS.longestRunKm) ? null : 'longestRunOutOfRange';
  const { longestRunKm, longestRunMin } = completeLongestRun(draft); // throws when neither is given
  return within(longestRunMin as number, PLAN_INPUT_LIMITS.longestRunMin) && within(longestRunKm, PLAN_INPUT_LIMITS.longestRunKm) ? null : 'longestRunMin';
};
