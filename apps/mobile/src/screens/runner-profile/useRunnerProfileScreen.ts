import { hmBlockKm, MINIMUMS, PLAN_INPUT_LIMITS, PLAN_WEEKS, type ConsistentWeeks, type RunsPerWeek, type Weekday } from '@paceplan/core';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';

import { toIsoDate, type ChipOption } from '@/components';
import { getPendingResult } from '@/data/pendingResult';
import { usePlanData } from '@/data/PlanDataProvider';
import { getPlanDraft, patchPlanDraft, resolveStart, type ProfileValues } from '@/data/planDraft';
import { useFormState } from '@/hooks/useFormState';
import { formatMinutes } from '@/i18n/formatMinutes';

import {
  birthYearRange,
  parseNumber,
  PERSONAL_LIMITS,
  readProfile,
  type ProfileBlock,
  type ProfileErrors,
} from './runnerProfile.logic';

const RUNS: RunsPerWeek[] = [3, 4, 5, 6];
const DAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const CONSISTENT = [
  ['<4', 'profile.consistentShort'],
  ['4-5', 'profile.consistentMid'],
  ['6+', 'profile.consistentLong'],
] as const;
const DEFAULT_RUNS: RunsPerWeek = 4;
const SUNDAY: Weekday = 6; // D5c

type YesNo = 'yes' | 'no';
const toYesNo = (v: boolean | null): YesNo | null => (v === null ? null : v ? 'yes' : 'no');
const toDigits = (n: number | null | undefined, comma = false) => (n == null ? '' : comma ? String(n).replace('.', ',') : String(n));

/** Defaults (D5c): safety and fitness answers start unset; personal fields come from the saved profile. */
function initialValues(saved: ReturnType<typeof usePlanData>['data']): ProfileValues {
  const p = saved?.profile;
  return {
    km: '', longestUnit: 'km', longest: '', runsPerWeek: DEFAULT_RUNS, longRunDay: SUNDAY,
    fastWorkouts: null, consistentWeeks: null, canRun5k: null,
    name: p?.displayName ?? '', birthYear: toDigits(p?.birthYear), sex: p?.sex ?? null,
    weightKg: toDigits(p?.weightKg, true), heightCm: toDigits(p?.heightCm),
  };
}

/** Runner-profile step of create-plan: the required answers and the optional personal fields. */
export function useRunnerProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const planData = usePlanData();
  // Read once: saving clears the draft and the pending result while this screen is still under the next ones (Task 7).
  const [{ goal, pending }] = useState(() => ({ goal: getPlanDraft().goal, pending: getPendingResult() }));
  const start = planData.status === 'ready' ? resolveStart(planData.data?.vdot ?? null, pending) : null;
  const { values, getValues, edit, showsError, isTyping } = useFormState<ProfileValues>(
    () => getPlanDraft().profile ?? initialValues(planData.data),
    (profile) => patchPlanDraft({ profile }),
  );
  const read = goal && start ? readProfile(values, goal, start.vdot, toIsoDate(new Date())) : null;
  const errors: ProfileErrors = !read || read.ok ? {} : read.errors;
  // Typing in another field (name, weight) keeps the block: hiding it would make the button jump.
  const blocks = !read || read.ok || isTyping('km', 'longest') ? [] : read.blocks;

  // Opened without the goal step (or without a VDOT): back to the start of the flow.
  const lost = !goal || (planData.status === 'ready' && !start);
  useEffect(() => {
    if (lost) router.replace('/create-plan');
  }, [lost, router]);

  const unit = values.longestUnit;
  const fieldError = (key: keyof ProfileValues, ...dependsOn: (keyof ProfileValues)[]): string | undefined => {
    const code = errors[key];
    // An unanswered question shows no error: the disabled button says the form is not done.
    if (!code || code === 'required' || !showsError(key, ...dependsOn)) return undefined;
    const kmLimits = PLAN_INPUT_LIMITS.longestRunKm;
    const minLimits = PLAN_INPUT_LIMITS.longestRunMin;
    switch (code) {
      case 'notNumber':
        return t('errors.notNumber', { example: key === 'km' ? 40 : unit === 'km' ? 15 : 90 });
      case 'kmOutOfRange':
        return t('errors.kmOutOfRange', PLAN_INPUT_LIMITS.kmPerWeek);
      case 'longestRunOutOfRange':
      case 'longestRunMin':
        return unit === 'km' ? t('errors.longestKm', kmLimits) : t('errors.longestMin', minLimits);
      case 'birthYear':
        return t('errors.birthYear', birthYearRange(toIsoDate(new Date())));
      case 'weight':
        return t('errors.weight', PERSONAL_LIMITS.weightKg);
      case 'height':
        return t('errors.height', PERSONAL_LIMITS.heightCm);
      default:
        return t(`errors.${code}`);
    }
  };
  const blockText = (code: ProfileBlock) =>
    t(`errors.${code}`, {
      ...PLAN_INPUT_LIMITS.runsPerWeek, // min and max
      km: code === 'fmKmTooLow' ? MINIMUMS.FM.blockKm : hmBlockKm(start?.vdot ?? 0),
      weeks: code === 'raceTooFar' ? PLAN_WEEKS.maxDaysOut / 7 : PLAN_WEEKS.minDaysOut / 7,
    });

  const onContinue = () => {
    if (!goal || !start) return;
    Keyboard.dismiss();
    const latest = readProfile(getValues(), goal, start.vdot, toIsoDate(new Date())); // not this render's values
    if (!latest.ok) return;
    // Same answers as before: keep the FM plan chosen then. Other answers start from their own suggestion.
    const { fmPlan, ...before } = getPlanDraft().input ?? {};
    const same = fmPlan && JSON.stringify(before) === JSON.stringify(latest.input);
    patchPlanDraft({ input: same ? { ...latest.input, fmPlan } : latest.input, personal: latest.personal, firstResult: start.firstResult });
    // The generating route comes in Task 7, so the typed-routes list does not have it yet.
    router.push((goal.goal === 'FM' ? '/create-plan/plans' : '/create-plan/generating') as Href);
  };

  const yesNo: ChipOption<YesNo>[] = [
    { value: 'yes', label: t('profile.yes') },
    { value: 'no', label: t('profile.no') },
  ];
  const minutes = unit === 'min' ? parseNumber(values.longest) : null;
  const isFm = goal?.goal === 'FM';
  const form = {
    km: values.km,
    kmError: fieldError('km'),
    onKmChange: (km: string) => edit({ km }, 'km'),
    unitOptions: [
      { value: 'km', label: t('profile.unitKm') },
      { value: 'min', label: t('profile.unitMin') },
    ] as ChipOption<'km' | 'min'>[],
    longestUnit: unit,
    onUnitChange: (longestUnit: 'km' | 'min') => edit({ longestUnit }), // keeps the typed text, only its meaning changes
    longestLabel: unit === 'km' ? t('profile.longestKm') : t('profile.longestMin'),
    longest: values.longest,
    longestHint: minutes !== null && minutes >= 60 ? formatMinutes(minutes) : undefined,
    longestError: fieldError('longest', 'km'),
    onLongestChange: (longest: string) => edit({ longest }, 'longest'),
    runsOptions: RUNS.map((n) => ({ value: String(n), label: String(n) })),
    runsPerWeek: String(values.runsPerWeek),
    onRunsChange: (n: string) => edit({ runsPerWeek: Number(n) as RunsPerWeek }),
    dayOptions: DAYS.map((d) => ({ value: String(d), label: t(`profile.day${d}`) })),
    longRunDay: String(values.longRunDay),
    onDayChange: (d: string) => edit({ longRunDay: Number(d) as Weekday }),
    showFast: isFm,
    yesNo,
    fastWorkouts: toYesNo(values.fastWorkouts),
    onFastChange: (v: YesNo) => edit({ fastWorkouts: v === 'yes' }),
    consistentOptions: CONSISTENT.map(([value, key]) => ({ value: value as ConsistentWeeks, label: t(key) })),
    consistentWeeks: values.consistentWeeks,
    onConsistentChange: (consistentWeeks: ConsistentWeeks) => edit({ consistentWeeks }),
    canRun5k: toYesNo(values.canRun5k),
    canRun5kError: fieldError('canRun5k'),
    onCanRun5kChange: (v: YesNo) => edit({ canRun5k: v === 'yes' }),
    name: values.name,
    onNameChange: (name: string) => edit({ name }, 'name'),
    birthYear: values.birthYear,
    birthYearError: fieldError('birthYear'),
    onBirthYearChange: (birthYear: string) => edit({ birthYear }, 'birthYear'),
    sexOptions: [
      { value: 'male', label: t('profile.male') },
      { value: 'female', label: t('profile.female') },
      { value: 'none', label: t('profile.noSex') },
    ] as ChipOption<'male' | 'female' | 'none'>[],
    sex: (values.sex ?? 'none') as 'male' | 'female' | 'none',
    onSexChange: (sex: 'male' | 'female' | 'none') => edit({ sex: sex === 'none' ? null : sex }),
    weightKg: values.weightKg,
    weightError: fieldError('weightKg'),
    onWeightChange: (weightKg: string) => edit({ weightKg }, 'weightKg'),
    heightCm: values.heightCm,
    heightError: fieldError('heightCm'),
    onHeightChange: (heightCm: string) => edit({ heightCm }, 'heightCm'),
  };
  return {
    status: planData.status === 'ready' ? null : planData.status,
    onRetry: planData.reload,
    form,
    blockTexts: blocks.map((code) => blockText(code)),
    canContinue: read?.ok ?? false,
    onContinue,
  };
}
