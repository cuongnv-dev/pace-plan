import { RACE_DISTANCE_M, raceTimeForVdot, RESULT_LIMITS, VDOT_LIMITS, type PlanInput } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { formatDuration } from '@/components';

/** What the goal-time errors name: the times a plan takes, from VDOT 85 to the longest result, and how to type one. */
export const goalTimeParams = (goal: PlanInput['goal'], t: TFunction) => ({
  min: formatDuration(Math.ceil(raceTimeForVdot(RACE_DISTANCE_M[goal], VDOT_LIMITS.max))),
  max: formatDuration(RESULT_LIMITS.maxDurationS),
  example: t(`createPlan.example${goal}`),
});
