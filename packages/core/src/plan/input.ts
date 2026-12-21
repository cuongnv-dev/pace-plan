import { PLAN_INPUT_LIMITS, PLAN_WEEKS, RESULT_LIMITS, VDOT_LIMITS } from '../rules';
import { RACE_DISTANCE_M } from '../distances';
import { assertIsoDate, daysBetween } from './dates';
import { pacesForVdot } from '../paces';
import { floorTo, minutesForKm } from './limits';
import { vdotFromResult } from '../vdot';
import type { PlanInput } from './types';

export type PlanInputError =
  | 'raceTooSoon'
  | 'raceTooFar'
  | 'kmOutOfRange'
  | 'longestRunOutOfRange'
  | 'longestRunMin'
  | 'goalTimeOutOfRange'
  | 'vdotOutOfRange'
  | 'runsOutOfRange';

const within = (n: number, { min, max }: { min: number; max: number }) => n >= min && n <= max;

/**
 * The goal step of the form: race date window and goal time. A time faster than VDOT 85 is an input error too
 * (owner 2026-12-15, D5f): "430" typed for 4:30 would be read as 4 min 30 s.
 */
export const validateGoal = (g: Pick<PlanInput, 'goal' | 'today' | 'raceDate' | 'goalTimeS'>): PlanInputError[] => {
  const errors: PlanInputError[] = [];
  const daysOut = daysBetween(assertIsoDate(g.today), assertIsoDate(g.raceDate));
  if (daysOut < PLAN_WEEKS.minDaysOut) errors.push('raceTooSoon');
  if (daysOut > PLAN_WEEKS.maxDaysOut) errors.push('raceTooFar');
  const inDuration = within(g.goalTimeS, { min: RESULT_LIMITS.minDurationS, max: RESULT_LIMITS.maxDurationS });
  if (!inDuration || vdotFromResult(RACE_DISTANCE_M[g.goal], g.goalTimeS) > VDOT_LIMITS.max) errors.push('goalTimeOutOfRange');
  return errors;
};

/** Every reason the create-plan input is rejected (spec 7.2, D2v); empty when it is valid. */
export const validatePlanInput = (input: PlanInput): PlanInputError[] => {
  const goalErrors = validateGoal(input);
  const errors: PlanInputError[] = goalErrors.filter((e) => e !== 'goalTimeOutOfRange');
  if (!within(input.currentKmPerWeek, PLAN_INPUT_LIMITS.kmPerWeek)) errors.push('kmOutOfRange');
  if (!within(input.longestRunKm, PLAN_INPUT_LIMITS.longestRunKm) || input.longestRunKm > input.currentKmPerWeek) {
    errors.push('longestRunOutOfRange');
  }
  if (goalErrors.includes('goalTimeOutOfRange')) errors.push('goalTimeOutOfRange'); // keeps the error order
  if (!within(input.vdot, VDOT_LIMITS)) errors.push('vdotOutOfRange');
  const { min, max } = PLAN_INPUT_LIMITS.runsPerWeek;
  if (!Number.isInteger(input.runsPerWeek) || !within(input.runsPerWeek, { min, max: max[input.goal] })) {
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
 * checked; a derived km must be within the km bounds, and has its own errors because the minutes typed are allowed. Run before `completeLongestRun`.
 */
export const validateLongestRunDraft = (draft: PlanInputDraft): 'longestRunOutOfRange' | 'longestRunMin' | 'longestRunMinTooShort' | 'longestRunMinTooLong' | null => {
  if (draft.longestRunKm !== undefined) return within(draft.longestRunKm, PLAN_INPUT_LIMITS.longestRunKm) ? null : 'longestRunOutOfRange';
  const { longestRunKm, longestRunMin } = completeLongestRun(draft); // throws when neither is given
  if (!within(longestRunMin as number, PLAN_INPUT_LIMITS.longestRunMin)) return 'longestRunMin';
  const { min, max } = PLAN_INPUT_LIMITS.longestRunKm;
  return longestRunKm < min ? 'longestRunMinTooShort' : longestRunKm > max ? 'longestRunMinTooLong' : null;
};
