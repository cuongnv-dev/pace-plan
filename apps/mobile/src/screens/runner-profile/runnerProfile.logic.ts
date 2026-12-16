import {
  checkMinimums,
  completeLongestRun,
  parseDuration,
  parseKm,
  PLAN_INPUT_LIMITS,
  validateLongestRunDraft,
  validatePlanInput,
  type MinimumCheck,
  type PlanInput,
  type PlanInputDraft,
  type PlanInputError,
} from '@paceplan/core';

import { toIsoDate } from '@/components';
import type { Profile } from '@/data/planApi';
import type { GoalValues, ProfileValues } from '@/data/planDraft';
import i18n from '@/i18n';

/** Bounds of the optional personal fields. Weight and height follow the profiles table (numeric(4,1), integer). */
export const PERSONAL_LIMITS = {
  birthYearMin: 1920,
  /** The runner is at least this old: the latest birth year is this year minus it. */
  birthYearMinAge: 10,
  weightKg: { min: 30, max: 200 },
  heightCm: { min: 120, max: 220 },
  nameMaxLength: 100, // profiles.display_name
} as const;

export const birthYearRange = (today: string) => ({ min: PERSONAL_LIMITS.birthYearMin, max: Number(today.slice(0, 4)) - PERSONAL_LIMITS.birthYearMinAge });

export type ProfileFieldError =
  | 'required'
  | 'notNumber'
  | 'kmOutOfRange'
  | 'longestRunOutOfRange'
  | 'longestRunMin'
  | 'cannotRun5k'
  | 'birthYear'
  | 'weight'
  | 'height';
export type ProfileErrors = Partial<Record<keyof ProfileValues, ProfileFieldError>>;
/** Form-level codes: no field of this step owns them. */
export type ProfileBlock = Exclude<PlanInputError, 'kmOutOfRange' | 'longestRunOutOfRange' | 'longestRunMin' | 'cannotRun5k'> | MinimumCheck['block'][number];
export type ProfileRead =
  | { ok: true; input: PlanInput; personal: Profile }
  | { ok: false; errors: ProfileErrors; blocks: ProfileBlock[] };

/** Plain number typed with "." or ","; null on bad syntax. */
export const parseNumber = (text: string): number | null => {
  const m = parseKm(text);
  return m === null ? null : m / 1000;
};
const inRange = (n: number, { min, max }: { min: number; max: number }) => n >= min && n <= max;

/** Optional fields: empty is fine (null); a typed value must be valid. */
function readPersonal(v: ProfileValues, today: string): { personal: Profile; errors: ProfileErrors } {
  const errors: ProfileErrors = {};
  const optional = <T>(text: string, key: 'birthYear' | 'weightKg' | 'heightCm', code: ProfileFieldError, read: (t: string) => T | null): T | null => {
    if (!text.trim()) return null;
    const n = read(text.trim());
    if (n === null) errors[key] = code;
    return n;
  };
  const year = birthYearRange(today);
  const birthYear = optional(v.birthYear, 'birthYear', 'birthYear', (t) => (/^\d{4}$/.test(t) && inRange(Number(t), year) ? Number(t) : null));
  const weightKg = optional(v.weightKg, 'weightKg', 'weight', (t) => {
    const n = parseNumber(t);
    return n !== null && inRange(n, PERSONAL_LIMITS.weightKg) ? Math.round(n * 10) / 10 : null;
  });
  const heightCm = optional(v.heightCm, 'heightCm', 'height', (t) => (/^\d+$/.test(t) && inRange(Number(t), PERSONAL_LIMITS.heightCm) ? Number(t) : null));
  const displayName = v.name.trim().slice(0, PERSONAL_LIMITS.nameMaxLength) || null;
  return { personal: { displayName, birthYear, sex: v.sex, weightKg, heightCm }, errors };
}

/**
 * Reads the profile step: answers and number syntax, then core's checks in order (longest-run draft, plan input,
 * block minimums). Each error goes to its field; codes with no field here go to `blocks`.
 */
export function readProfile(v: ProfileValues, goal: GoalValues, vdot: number, today: string): ProfileRead {
  const required = <K extends keyof ProfileValues>(key: K, errors: ProfileErrors) => {
    if (v[key] === null) errors[key] = 'required';
  };
  const errors: ProfileErrors = {};
  required('consistentWeeks', errors);
  required('canRun5k', errors);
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
    canRun5k: v.canRun5k ?? true,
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
    else if (e === 'cannotRun5k') errors.canRun5k = e;
    else blocks.push(e);
  }
  if (!Object.keys(errors).length && !blocks.length) blocks.push(...checkMinimums(input, null).block);
  Object.assign(errors, personalErrors); // last: a bad optional field does not hide the plan's own problems
  return Object.keys(errors).length || blocks.length ? { ok: false, errors, blocks } : { ok: true, input, personal };
}

/** Minutes → "45 phút", "2 giờ 30 phút", "2 giờ". */
export function formatMinutes(min: number): string {
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return i18n.t('time.minutes', { m });
  return m === 0 ? i18n.t('time.hours', { h }) : i18n.t('time.hoursMinutes', { h, m });
}
