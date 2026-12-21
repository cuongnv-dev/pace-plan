import { hmBlockKm, MINIMUMS, PLAN_INPUT_LIMITS, PLAN_WEEKS, type ConsistentWeeks, type RunsPerWeek, type Weekday } from '@paceplan/core';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';

import { parseNumber, personalValues, usePersonalForm, type ChipOption } from '@/components';
import { goalTimeParams } from '@/data/goalTime.logic';
import { getPendingResult } from '@/data/pendingResult';
import { usePlanData } from '@/data/PlanDataProvider';
import { getPlanDraft, patchPlanDraft, resolveStart, type ProfileValues } from '@/data/planDraft';
import { NO_PROFILE } from '@/data/profile.logic';
import { useFormState } from '@/hooks/useFormState';
import { formatMinutes } from '@/i18n/formatMinutes';
import { toIsoDate } from '@/i18n/isoDate';
import { spokenText } from '@/i18n/spoken.logic';

import { readProfile, type ProfileBlock, type ProfileErrors } from './runnerProfile.logic';

const RUNS: RunsPerWeek[] = [3, 4, 5, 6, 7];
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

/** Defaults (D5c): safety and fitness answers start unset; personal fields come from the saved profile. */
function initialValues(saved: ReturnType<typeof usePlanData>['data']): ProfileValues {
  return {
    km: '', longestUnit: 'km', longest: '', runsPerWeek: DEFAULT_RUNS, longRunDay: SUNDAY,
    fastWorkouts: null, consistentWeeks: null,
    ...personalValues(saved?.profile ?? null),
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
  const maxRuns = PLAN_INPUT_LIMITS.runsPerWeek.max[goal?.goal ?? 'HM'];
  // What the personal fields are compared with when they are saved: the data this form was filled from, not a later load.
  const [known] = useState(() => planData.data?.profile ?? NO_PROFILE);
  const keep = (profile: ProfileValues) => patchPlanDraft({ profile, profileKnown: getPlanDraft().profileKnown ?? known });
  const state = useFormState<ProfileValues>(
    () => {
      const v = { ...initialValues(planData.data), ...getPlanDraft().profile };
      return { ...v, runsPerWeek: Math.min(v.runsPerWeek, maxRuns) as RunsPerWeek }; // 7 from an HM draft, now FM
    },
    keep,
  );
  const [today, setToday] = useState(() => toIsoDate(new Date()));
  const { values, getValues, edit, showsError, isTyping, endTyping } = state;
  const read = goal && start ? readProfile(values, goal, start.vdot, today) : null;
  const errors: ProfileErrors = !read || read.ok ? {} : read.errors;
  const personalForm = usePersonalForm(state, errors);
  // Typing in another field (name, weight) keeps the block: hiding it would make the button jump.
  const blocks = !read || read.ok || isTyping('km', 'longest') ? [] : read.blocks;

  // Opened without the goal step (or without a VDOT): back to the start of the flow. From a link, a kept draft may have
  // the goal, but the saved personal fields are not there yet to fill in.
  const [tooEarly] = useState(planData.status !== 'ready');
  const lost = !goal || tooEarly || (planData.status === 'ready' && !start);
  useEffect(() => {
    if (lost) router.replace('/create-plan');
  }, [lost, router]);

  const unit = values.longestUnit;
  const fieldError = (key: 'km' | 'longest', ...dependsOn: (keyof ProfileValues)[]): string | undefined => {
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
      case 'longestRunMinTooShort':
        return t('errors.longestRunMinTooShort', { minKm: kmLimits.min });
      case 'longestRunMinTooLong':
        return t('errors.longestRunMinTooLong', { maxKm: kmLimits.max });
    }
  };
  const blockText = (code: ProfileBlock) => {
    // Only from a draft kept by an older app: the goal step checks it.
    if (code === 'goalTimeOutOfRange') return t(`errors.${code}`, goalTimeParams(goal?.goal ?? 'HM', t));
    return t(`errors.${code}`, {
      min: PLAN_INPUT_LIMITS.runsPerWeek.min,
      max: maxRuns,
      km: code === 'fmKmTooLow' ? MINIMUMS.FM.blockKm : hmBlockKm(start?.vdot ?? 0),
      weeks: code === 'raceTooFar' ? PLAN_WEEKS.maxDaysOut / 7 : PLAN_WEEKS.minDaysOut / 7,
    });
  };

  const onContinue = () => {
    if (!goal || !start) return;
    Keyboard.dismiss();
    const now = toIsoDate(new Date());
    setToday(now); // open since yesterday: an error of today must show
    endTyping();
    const latest = readProfile(getValues(), goal, start.vdot, now); // not this render's values
    if (!latest.ok) return;
    keep(getValues());
    // Same answers as before: keep the FM plan chosen then. Other answers start from their own suggestion.
    const { input, lastInput } = getPlanDraft();
    const { fmPlan, ...before } = input ?? lastInput ?? {};
    const same = fmPlan && JSON.stringify(before) === JSON.stringify(latest.input);
    patchPlanDraft({ input: same ? { ...latest.input, fmPlan } : latest.input, personal: latest.personal, firstResult: start.firstResult });
    router.navigate(goal.goal === 'FM' ? '/create-plan/plans' : '/create-plan/generating');
  };

  const yesNo: ChipOption<YesNo>[] = [
    { value: 'yes', label: t('profile.yes') },
    { value: 'no', label: t('profile.no') },
  ];
  const minutes = unit === 'min' ? parseNumber(values.longest) : null;
  const showsHours = minutes !== null && minutes >= 60 && minutes <= PLAN_INPUT_LIMITS.longestRunMin.max;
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
    longestHint: showsHours ? formatMinutes(minutes) : undefined,
    longestError: fieldError('longest', 'km'),
    onLongestChange: (longest: string) => edit({ longest }, 'longest'),
    runsOptions: RUNS.filter((n) => n <= maxRuns).map((n) => ({ value: String(n), label: String(n) })),
    runsPerWeek: String(values.runsPerWeek),
    onRunsChange: (n: string) => edit({ runsPerWeek: Number(n) as RunsPerWeek }),
    dayOptions: DAYS.map((d) => ({ value: String(d), label: t(`profile.day${d}`) })),
    longRunDay: String(values.longRunDay),
    onDayChange: (d: string) => edit({ longRunDay: Number(d) as Weekday }),
    showFast: isFm,
    yesNo,
    fastWorkouts: toYesNo(values.fastWorkouts),
    onFastChange: (v: YesNo) => edit({ fastWorkouts: v === 'yes' }),
    consistentOptions: CONSISTENT.map(([value, key]) => ({ value: value as ConsistentWeeks, label: t(key), spoken: spokenText(t(key), t) })),
    consistentWeeks: values.consistentWeeks,
    onConsistentChange: (consistentWeeks: ConsistentWeeks) => edit({ consistentWeeks }),
  };
  return {
    status: planData.status === 'ready' ? null : planData.status,
    onRetry: planData.reload,
    form,
    personalForm,
    blockTexts: blocks.map((code) => blockText(code)),
    canContinue: read?.ok ?? false,
    onContinue,
  };
}
