import { validatePlanInput } from './input';
import { generateFmPlan } from './fm/dispatch';
import { generateHmPlan } from './hm/generate';
import type { Plan, PlanInput } from './types';

/**
 * The training plan from today to race day (spec 7.3). HM: `generateHmPlan` (book Ch.13). FM: `generateFmPlan` (book
 * Ch.14, Plan 2e-a). Call it only after `validatePlanInput` returns `[]`; it throws otherwise.
 */
export const generatePlan = (input: PlanInput): Plan => {
  const errors = validatePlanInput(input);
  if (errors.length) throw new Error(`Invalid plan input: ${errors.join(', ')}`);
  return input.goal === 'HM' ? generateHmPlan(input) : generateFmPlan(input);
};
