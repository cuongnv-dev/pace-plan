import { PLAN_WEEKS } from '@paceplan/core';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';

import { formatDurationInput, type ChipOption } from '@/components';
import { getPendingResult } from '@/data/pendingResult';
import { usePlanData } from '@/data/PlanDataProvider';
import { getPlanDraft, patchPlanDraft, resolveStart, type GoalValues } from '@/data/planDraft';
import { useFormState } from '@/hooks/useFormState';
import { toIsoDate } from '@/i18n/isoDate';

import { readGoal, type GoalErrors } from './createPlan.logic';

const DAYS_OUT = 126; // 18 weeks: the native length of the Basic, 2Q and Final 18 plans (D5c)
const WEEKS = { raceTooSoon: PLAN_WEEKS.minDaysOut / 7, raceTooFar: PLAN_WEEKS.maxDaysOut / 7 } as const;

const defaultGoal = (): GoalValues => {
  const raceDate = new Date();
  raceDate.setDate(raceDate.getDate() + DAYS_OUT);
  return { goal: 'HM', raceDate, goalTime: '' };
};

/** Goal step of create-plan: goal, race date and goal time, or the notice when there is no VDOT to plan from. */
export function useCreatePlanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const planData = usePlanData();
  const { values, getValues, edit, showsError } = useFormState<GoalValues>(
    () => getPlanDraft().goal ?? defaultGoal(),
    (goal) => patchPlanDraft({ goal }),
  );
  const read = readGoal(values, toIsoDate(new Date()));
  const errors: GoalErrors = read.ok ? {} : read.errors;

  const onContinue = () => {
    Keyboard.dismiss();
    if (!readGoal(getValues(), toIsoDate(new Date())).ok) return; // the latest values, not this render's
    patchPlanDraft({ goal: getValues() });
    router.navigate('/create-plan/profile'); // not push: a double tap must not stack the step twice
  };

  const goalOptions: ChipOption<'HM' | 'FM'>[] = [
    { value: 'HM', label: 'HM' },
    { value: 'FM', label: 'FM' },
  ];
  const ready = planData.status === 'ready';
  const hasVdot = ready && resolveStart(planData.data?.vdot ?? null, getPendingResult()) !== null;
  return {
    // Not ready yet: the screen shows loading or the retry instead of the form.
    status: planData.status === 'ready' ? null : planData.status,
    onRetry: planData.reload,
    hasVdot,
    onToPace: () => router.dismissTo('/pace'), // navigate would stack a second set of tabs
    form: {
      goalOptions,
      goal: values.goal,
      onGoalChange: (goal: 'HM' | 'FM') => edit({ goal }),
      raceDate: values.raceDate,
      minDate: new Date(), // the 12–26 week window is not enforced by the picker, so its errors can be reached
      onRaceDateChange: (raceDate: Date) => edit({ raceDate }),
      raceDateError: errors.raceDate && t(`errors.${errors.raceDate}`, { weeks: WEEKS[errors.raceDate] }),
      goalTime: values.goalTime,
      onGoalTimeChange: (text: string) => edit({ goalTime: formatDurationInput(text, getValues().goalTime) }, 'goalTime'),
      goalTimeError: errors.goalTime && showsError('goalTime') ? t(`errors.${errors.goalTime}`) : undefined,
    },
    canContinue: read.ok,
    onContinue,
  };
}
