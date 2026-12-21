import type { IsoDate, Session, Week } from '@paceplan/core';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { sessionCard } from '@/components';
import { useHealthSync } from '@/data/HealthSyncProvider';
import { usePlanData } from '@/data/PlanDataProvider';
import { useAnnounce } from '@/hooks/useAnnounce';
import { useAppUpdate } from '@/hooks/useAppUpdate';
import { useListKey } from '@/hooks/useListKey';
import { planWeeks } from '@/data/planWeeks.logic';
import { sessionPaces } from '@/data/sessionPaces.logic';
import { runText } from '@/data/runText.logic';
import { useToday } from '@/hooks/useToday';

import { todayView } from './today.logic';

/** Today: the session of the runner's local day, the next one on a rest day, or the way to a new plan; and the runs of the day. */
export function useTodayScreen() {
  const { t } = useTranslation();
  const listKey = useListKey();
  const router = useRouter();
  const { status, data, reload } = usePlanData();
  const { available, connection, error } = useHealthSync();
  const today = useToday();
  const onUpdate = useAppUpdate();
  const active = data?.active ?? null;
  const view = todayView(active?.plan ?? null, today);

  useAnnounce(onUpdate && status === 'ready' ? t('today.update') : null);

  const openHealth = () => router.navigate('/apple-health');
  const openDay = (date: IsoDate) => router.navigate(`/session/${date}`); // not push: a double tap must not open it twice

  const card = (session: Session, week: Week) => {
    const paces = data && sessionPaces(data, week, session.date);
    return paces && { ...sessionCard(session, paces, t), onPress: () => openDay(session.date) };
  };

  const runs = (data?.runs ?? []).filter((r) => r.date === today).map((run) => {
    const { title, detail, label } = runText(run, t);
    return { id: run.uuid, title, detail, label, onPress: () => router.navigate(`/run/${run.uuid}`) }; // not push: a double tap must not open it twice
  });

  return {
    listKey,
    // Not ready yet: the screen shows loading or the retry.
    status: status === 'ready' ? null : status,
    onRetry: reload,
    onUpdate,
    kind: view.kind,
    // Connected, but new runs do not come any more: say why.
    note:
      view.kind === 'noPlan' ? t('today.noPlan') : view.kind === 'finished' ? t(connection === 'on' ? 'appleHealth.finished' : 'today.finished') : undefined,
    runs,
    card: view.kind === 'session' ? card(view.session, view.week) : view.kind === 'rest' ? card(view.next, view.week) : null,
    week: data && active ? (planWeeks(active.plan, today, t, { runs: data.runs, sessionIds: active.sessionIds, pastRaces: data.pastRaces }).find((w) => w.isCurrent) ?? null) : null,
    onOpenDay: openDay,
    onConnectHealth: active && available && connection === 'none' ? openHealth : undefined,
    onSyncFailed: connection === 'on' && error ? openHealth : undefined,
    onCreatePlan: () => router.navigate('/create-plan'), // not push: a double tap must not open it twice
  };
}
