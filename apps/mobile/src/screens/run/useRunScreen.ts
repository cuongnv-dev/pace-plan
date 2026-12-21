import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { sessionTitle } from '@/components';
import { usePlanData } from '@/data/PlanDataProvider';
import { ofEarlierPlan, sessionOn } from '@/data/planWeeks.logic';
import { formatDate } from '@/i18n/formatDate';

import { runRows } from './run.logic';

/** Run detail: the synced run in the route, and the session planned on its day. */
export function useRunScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { status, data, reload } = usePlanData();
  const active = data?.active ?? null;
  const run = data?.runs.find((r) => r.uuid === id);

  const session = () => {
    if (!run || !active) return null;
    // Not the session of the day: that one belongs to the new plan, and its screen does not list this run.
    if (ofEarlierPlan(run, active.sessionIds)) return { title: t('runs.sessionEarlier') };
    const planned = sessionOn(active.plan, run.date)?.session;
    if (!planned) return null;
    const matched = run.sessionId !== null && run.sessionId === active.sessionIds[run.date];
    return {
      title: sessionTitle(planned, t),
      detail: t(matched ? 'runs.sessionMatched' : 'runs.sessionOpen'),
      onPress: () => router.navigate(`/session/${run.date}`), // not push: a double tap must not open it twice
    };
  };

  return {
    status: status === 'ready' ? null : status,
    onRetry: reload,
    description: run ? formatDate(run.date) : t('runs.none'),
    rows: run ? runRows(run, t) : [],
    session: session(),
    // Opened from a link there is nothing to go back to.
    onClose: () => (router.canGoBack() ? router.back() : router.replace('/today')),
  };
}
