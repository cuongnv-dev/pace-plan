import { checkMinimums, generatePlan, goalCheck, suggestFmPlan, validatePlanInput, type IsoDate, type Plan, type PlanInput } from '@paceplan/core';

import type { PlanDraft } from '@/data/planDraft';

export const GENERATING_STEP_MS = 1000;
export const GENERATING_STEPS = ['vdot', 'phases', 'volume', 'sessions', 'safety'] as const;

/** Training weeks of a plan: week 0 (the leftover days before week 1) is not counted. */
export const planWeeks = (plan: Plan): number => plan.weeks.filter((w) => w.index > 0).length;

/** The plan of a valid input, with what the review says about it (spec 7.4). */
export function checkPlan(input: PlanInput): NonNullable<PlanDraft['checked']> {
  const plan = generatePlan(input);
  return { plan, goal: goalCheck(input, planWeeks(plan)), minimums: checkMinimums(input, plan) };
}

type Start =
  | { input: PlanInput; checked: NonNullable<PlanDraft['checked']> }
  | { backTo: '/create-plan' }
  | { backTo: '/create-plan/plans'; input: PlanInput };

/** Checks the draft's input against today: the app may have stayed open past midnight since the form was filled. */
export function startGenerating(typed: PlanInput | undefined, today: IsoDate): Start {
  if (!typed) return { backTo: '/create-plan' };
  const input = { ...typed, today };
  if (validatePlanInput(input).length) return { backTo: '/create-plan' };
  if (today !== typed.today && input.goal === 'FM' && !suggestFmPlan(input).offered.some((o) => o.id === input.fmPlan)) {
    delete input.fmPlan;
    return { backTo: '/create-plan/plans', input };
  }
  return { input, checked: checkPlan(input) };
}
