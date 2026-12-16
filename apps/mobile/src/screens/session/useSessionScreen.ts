import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { sessionCard } from '@/components';
import { usePlanData } from '@/data/PlanDataProvider';
import { weekPaces } from '@/data/weekPaces.logic';

import { sessionOn } from './session.logic';

/** Session detail: the plan's session on the day in the route. */
export function useSessionScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { date } = useLocalSearchParams<{ date: string }>();
  const { status, data, reload } = usePlanData();
  const active = data?.active ?? null;
  const found = active && sessionOn(active.plan, date);

  return {
    status: status === 'ready' ? null : status,
    onRetry: reload,
    card: found && sessionCard(found.session, weekPaces(found.week, data?.vdot, active.input), t),
    // Opened from a link there is nothing to go back to.
    onClose: () => (router.canGoBack() ? router.back() : router.replace('/plan')),
  };
}
