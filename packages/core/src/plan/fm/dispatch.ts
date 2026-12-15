import type { FmPlanId, Plan, PlanInput } from '../types';
import { generateBasic } from './basic';
import { generateCycle5 } from './cycle5';
import { generateFinal18 } from './final18';
import { CYCLE4, FINAL12, generateTwoQ, TWO_Q } from './generate';

/** FM program of a plan saved before Plan 2e (no `fmPlan`): 2Q. */
export const DEFAULT_FM_PLAN: FmPlanId = '2Q';

/** The FM plan of `input.fmPlan` (absent = `DEFAULT_FM_PLAN`). */
export const generateFmPlan = (input: PlanInput): Plan => {
  switch (input.fmPlan ?? DEFAULT_FM_PLAN) {
    case '2Q':
      return generateTwoQ(input, TWO_Q);
    case 'cycle4':
      return generateTwoQ(input, CYCLE4);
    case 'final12':
      return generateTwoQ(input, FINAL12);
    case 'final18':
      return generateFinal18(input, 'km');
    case 'final18Time':
      return generateFinal18(input, 'time');
    case 'cycle5':
      return generateCycle5(input);
    case 'basic':
      return generateBasic(input);
  }
};
