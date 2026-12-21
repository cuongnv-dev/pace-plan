import {
  checkMinimums,
  completeLongestRun,
  parseDuration,
  PLAN_INPUT_LIMITS,
  validateLongestRunDraft,
  validatePlanInput,
  type MinimumCheck,
  type PlanInput,
  type PlanInputDraft,
  type PlanInputError,
} from '@paceplan/core';

import { parseNumber, readPersonal, type PersonalErrors, type PersonalValues } from '@/components';
import type { Profile } from '@/data/planApi';
import type { GoalValues, ProfileValues } from '@/data/planDraft';
import { toIsoDate } from '@/i18n/isoDate';

export type ProfileFieldError =
  | 'required'
  | 'notNumber'
  | 'kmOutOfRange'
  | 'longestRunOutOfRange'
  | 'longestRunMin'
  | 'longestRunMinTooShort'
  | 'longestRunMinTooLong';
export type ProfileErrors = Partial<Record<Exclude<keyof ProfileValues, keyof PersonalValues>, ProfileFieldError>> & PersonalErrors;
/** Form-level codes: no field of this step owns them. */
export type ProfileBlock = Exclude<PlanInputError, 'kmOutOfRange' | 'longestRunOutOfRange' | 'longestRunMin'> | MinimumCheck['block'][number];
export type ProfileRead =
  | { ok: true; input: PlanInput; personal: Profile }
  | { ok: false; errors: ProfileErrors; blocks: ProfileBlock[] };

/**
 * Reads the profile step: answers and number syntax, then core's checks in order (longest-run draft, plan input,
 * block minimums). Each error goes to its field; codes with no field here go to `blocks`.
 */
export function readProfile(v: ProfileValues, goal: GoalValues, vdot: number, today: string): ProfileRead {
  const required = (key: 'consistentWeeks' | 'fastWorkouts', errors: ProfileErrors) => {
    if (v[key] === null) errors[key] = 'required';
  };
  const errors: ProfileErrors = {};
  required('consistentWeeks', errors);
  if (goal.goal === 'FM') required('fastWorkouts', errors);
  const km = parseNumber(v.km);
  const longest = parseNumber(v.longest);
  if (km === null) errors.km = 'notNumber';
  if (longest === null) errors.longest = 'notNumber';
  const { personal, errors: personalErrors } = readPersonal(v, today);

  // A missing answer gets a stand-in that passes core's checks, so the fields already filled are checked now.
  // It never reaches a plan: the missing answer is in `errors`, so the read is not ok.
  const draft: PlanInputDraft = {
    goal: goal.goal,
    today,
    raceDate: toIsoDate(goal.raceDate),
    goalTimeS: parseDuration(goal.goalTime) ?? 0, // the goal step validated it; a stale draft fails validatePlanInput
    runsPerWeek: v.runsPerWeek,
    longRunDay: v.longRunDay,
    currentKmPerWeek: km ?? PLAN_INPUT_LIMITS.kmPerWeek.max,
    vdot,
    consistentWeeks: v.consistentWeeks ?? undefined,
    ...(goal.goal === 'FM' ? { fastWorkouts6w: v.fastWorkouts ?? false } : {}),
    ...(longest === null || v.longestUnit === 'km' ? { longestRunKm: longest ?? PLAN_INPUT_LIMITS.longestRunKm.min } : { longestRunMin: longest }),
  };
  const blocks: ProfileBlock[] = [];
  const longestError = validateLongestRunDraft(draft);
  if (longestError) errors.longest ??= longestError;
  const input = completeLongestRun(draft);
  for (const e of validatePlanInput(input)) {
    if (e === 'kmOutOfRange') errors.km = e;
    else if (e === 'longestRunOutOfRange' || e === 'longestRunMin') errors.longest ??= e;
    else blocks.push(e);
  }
  if (km !== null && !errors.km) blocks.push(...checkMinimums(input, null).block); // it needs the km only
  Object.assign(errors, personalErrors); // last: a bad optional field does not hide the plan's own problems
  return Object.keys(errors).length || blocks.length ? { ok: false, errors, blocks } : { ok: true, input, personal };
}
