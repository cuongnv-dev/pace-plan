import { suggestMatches, type IsoDate, type Session, type Week } from '@paceplan/core';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { sessionCard, sessionTitle } from '@/components';
import { useHealthSync } from '@/data/HealthSyncProvider';
import { usePlanData } from '@/data/PlanDataProvider';
import { useListKey } from '@/hooks/useListKey';
import { planWeeks } from '@/data/planWeeks.logic';
import { sessionPaces } from '@/data/sessionPaces.logic';
import { runText } from '@/data/runText.logic';
import { useLinkRuns } from '@/hooks/useLinkRuns';
import { useToday } from '@/hooks/useToday';
import { formatDate } from '@/i18n/formatDate';

import { todayView } from './today.logic';

/** Today: the session of the runner's local day, the next one on a rest day, or the way to a new plan. */
export function useTodayScreen() {
  const { t } = useTranslation();
  const listKey = useListKey();
  const router = useRouter();
  const { status, data, reload } = usePlanData();
  const { available, connection } = useHealthSync();
  const { link, saving, error } = useLinkRuns();
  const today = useToday();
  const active = data?.active ?? null;
  const view = todayView(active?.plan ?? null, today);

  const card = (session: Session, week: Week) => {
    const paces = data && sessionPaces(data, week, session.date);
    return paces && sessionCard(session, paces, t);
  };

  const runPrompt = () => {
    const matches = data && active ? suggestMatches(active.sessionIds, data.runs) : [];
    const run = matches[0];
    const session = run && active?.plan.weeks.flatMap((w) => w.sessions).find((s) => s.date === run.date);
    if (!session) return null;
    return {
      run: runText(run, t),
      session: { title: sessionTitle(session, t), date: formatDate(session.date) },
      onConfirm: () => link([run]),
      onReject: () => link([{ ...run, sessionId: null, freeRun: true }]),
      confirmAll: matches.length > 1 ? { label: t('runs.confirmAll', { runs: matches.length }), onPress: () => link(matches) } : null,
      saving,
      error,
    };
  };

  return {
    listKey,
    // Not ready yet: the screen shows loading or the retry.
    status: status === 'ready' ? null : status,
    onRetry: reload,
    kind: view.kind,
    runPrompt: runPrompt(),
    card: view.kind === 'session' ? card(view.session, view.week) : view.kind === 'rest' ? card(view.next, view.week) : null,
    week: data && active ? (planWeeks(active.plan, today, t, { runs: data.runs, sessionIds: active.sessionIds }).find((w) => w.isCurrent) ?? null) : null,
    onOpenDay: (date: IsoDate) => router.navigate(`/session/${date}`), // not push: a double tap must not open it twice
    onConnectHealth: active && available && connection === 'none' ? () => router.navigate('/apple-health') : undefined,
    onCreatePlan: () => router.navigate('/create-plan'), // not push: a double tap must not open it twice
  };
}
