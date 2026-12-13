import { PLAN_INPUT_LIMITS, PLAN_WEEKS, RESULT_LIMITS, VDOT_LIMITS } from '../rules';
import { assertIsoDate, daysBetween } from './dates';
import type { PlanInput } from './types';

export type PlanInputError =
  | 'raceTooSoon'
  | 'raceTooFar'
  | 'cannotRun5k'
  | 'kmOutOfRange'
  | 'longestRunOutOfRange'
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
