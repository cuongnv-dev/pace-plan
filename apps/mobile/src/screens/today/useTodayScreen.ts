import { pacesForVdot, type Session, type Week } from '@paceplan/core';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { sessionCard } from '@/components';
import { usePlanData } from '@/data/PlanDataProvider';
import { useToday } from '@/hooks/useToday';

import { todayView } from './today.logic';

/** Today: the session of the runner's local day, the next one on a rest day, or the way to a new plan. */
export function useTodayScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { status, data, reload } = usePlanData();
  const today = useToday();
  const active = data?.active ?? null;
  const view = todayView(active?.plan ?? null, today);

  // A block of the plan may train below the current VDOT (spec 7.3), so the week's own VDOT wins.
  const card = (session: Session, week: Week) =>
    active && sessionCard(session, pacesForVdot(week.vdot ?? data?.vdot ?? active.input.vdot), t);

  return {
    // Not ready yet: the screen shows loading or the retry.
    status: status === 'ready' ? null : status,
    onRetry: reload,
    kind: view.kind,
    card: view.kind === 'session' ? card(view.session, view.week) : view.kind === 'rest' ? card(view.next, view.week) : null,
    onCreatePlan: () => router.navigate('/create-plan'), // not push: a double tap must not open it twice
  };
}
