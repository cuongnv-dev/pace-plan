import { formatOneDecimal, PLAN_WEEKS } from '@paceplan/core';
import { useCanGoBack, useFocusEffect, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';

import { formatDurationInput, type ChipOption } from '@/components';
import { goalTimeParams } from '@/data/goalTime.logic';
import { getPendingResult } from '@/data/pendingResult';
import { usePlanData } from '@/data/PlanDataProvider';
import { getPlanDraft, patchPlanDraft, resolveStart, type GoalValues } from '@/data/planDraft';
import { useFormState } from '@/hooks/useFormState';
import { toIsoDate } from '@/i18n/isoDate';

import { isSavedResult, readGoal, savedResultWarning, type GoalErrors } from './createPlan.logic';

const DAYS_OUT = 126; // 18 weeks: the native length of the Basic, 2Q and Final 18 plans (D5c)
const WEEKS = { raceTooSoon: PLAN_WEEKS.minDaysOut / 7, raceTooFar: PLAN_WEEKS.maxDaysOut / 7 } as const;

const daysFromNow = (days: number): Date => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
};
const defaultGoal = (): GoalValues => ({ goal: 'HM', raceDate: daysFromNow(DAYS_OUT), goalTime: '' });

/** Goal step of create-plan: goal, race date and goal time, or the notice when there is no VDOT to plan from. */
export function useCreatePlanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const planData = usePlanData();
  const canGoBack = useCanGoBack(); // not router.canGoBack(): read while rendering, it does not know this screen yet
  const { values, getValues, edit, showsError } = useFormState<GoalValues>(
    () => getPlanDraft().goal ?? defaultGoal(),
    (goal) => patchPlanDraft({ goal }),
  );
  // Read again when the runner comes back or continues: the race may have come too close since the form was opened.
  const [today, setToday] = useState(() => toIsoDate(new Date()));
  useFocusEffect(() => setToday(toIsoDate(new Date())));
  const read = readGoal(values, today);
  const errors: GoalErrors = read.ok ? {} : read.errors;

  const onContinue = () => {
    Keyboard.dismiss();
    const now = toIsoDate(new Date());
    setToday(now);
    if (!readGoal(getValues(), now).ok) return; // the latest values, not this render's
    patchPlanDraft({ goal: getValues() });
    router.navigate('/create-plan/profile'); // not push: a double tap must not stack the step twice
  };

  const goalOptions: ChipOption<'HM' | 'FM'>[] = [
    { value: 'HM', label: 'HM', spoken: t('plan.hm') },
    { value: 'FM', label: 'FM', spoken: t('pace.marathon') },
  ];
  const ready = planData.status === 'ready';
  const { data } = planData;
  const pending = getPendingResult();
  const hasVdot = ready && resolveStart(data?.vdot ?? null, pending) !== null;
  const warning = savedResultWarning(data?.vdotHistory[0], today);
  // What the runner may not expect of the plan they are about to make.
  const notes = [
    ...(data?.active ? [t('profileTab.newPlanNote')] : []),
    ...(data?.vdot && pending && !isSavedResult(pending, data.vdotHistory[0]) ? [t('createPlan.savedVdotUsed', { vdot: formatOneDecimal(data.vdot) })] : []),
  ];
  return {
    // Not ready yet: the screen shows loading or the retry instead of the form.
    status: planData.status === 'ready' ? null : planData.status,
    onRetry: planData.reload,
    hasVdot,
    warning: warning && t(`createPlan.${warning}`),
    notes,
    // Only when opened from a link: no screen below, so no way back.
    onClose: canGoBack ? null : () => (router.canGoBack() ? router.back() : router.replace('/today')),
    onToPace: () => router.dismissTo('/pace'), // navigate would stack a second set of tabs
    form: {
      goalOptions,
      goal: values.goal,
      onGoalChange: (goal: 'HM' | 'FM') => edit({ goal }),
      raceDate: values.raceDate,
      minDate: new Date(), // not 12 weeks out: a runner with a closer race must see why it is refused (spec 7.2)
      maxDate: daysFromNow(PLAN_WEEKS.maxDaysOut),
      onRaceDateChange: (raceDate: Date) => edit({ raceDate }),
      raceDateError: errors.raceDate && t(`errors.${errors.raceDate}`, { weeks: WEEKS[errors.raceDate] }),
      goalTime: values.goalTime,
      onGoalTimeChange: (text: string) => edit({ goalTime: formatDurationInput(text, getValues().goalTime) }, 'goalTime'),
      goalTimeError: errors.goalTime && showsError('goalTime') ? t(`errors.${errors.goalTime}`, goalTimeParams(values.goal, t)) : undefined,
    },
    canContinue: read.ok,
    onContinue,
  };
}
