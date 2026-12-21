import { planDays } from '@paceplan/core';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { useHealthSync } from '@/data/HealthSyncProvider';
import { usePlanData } from '@/data/PlanDataProvider';
import { useAnnounce } from '@/hooks/useAnnounce';
import { formatDate } from '@/i18n/formatDate';
import { useToday } from '@/hooks/useToday';
import { toIsoDate, toTime } from '@/i18n/isoDate';

/** Apple Health: what is read before connecting; then the last sync, "sync now" and "stop". */
export function useAppleHealthScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { status, data, reload } = usePlanData();
  const { connection, syncing, error, syncedAt, empty, connect, later, stop, syncNow } = useHealthSync();
  const today = useToday();
  const [synced, setSynced] = useState(false); // a sync ran while this screen was open
  if (syncing && !synced) setSynced(true);
  const hasPlan = !!data?.active;
  // Opened from a link there is nothing to go back to.
  const onClose = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  const lastSync = () => {
    if (!syncedAt) return undefined;
    const at = new Date(syncedAt);
    return t('appleHealth.lastSync', { time: toTime(at), date: formatDate(toIsoDate(at)) });
  };
  const hint = () => {
    if (status !== 'ready') return null;
    if (!data?.active) return t('appleHealth.noPlan');
    const { first, last } = planDays(data.active.plan);
    if (today > last) return t('appleHealth.finished');
    // iOS never says that access was refused or taken away: it looks like no runs.
    if (!syncedAt || syncing || error) return null;
    // The runs before that day, from the same week, were stored for an earlier plan.
    if (!data.runs.some((r) => r.date >= first)) return t('appleHealth.noRuns', { date: formatDate(first) });
    return empty ? t('appleHealth.empty') : null;
  };

  const texts = { lastSync: lastSync(), hint: hint() };
  const connected = connection === 'on'; // the texts below are only on the screen then
  useAnnounce(connected && synced && !syncing && !error ? [texts.lastSync, texts.hint].filter(Boolean).join('. ') : null);
  useAnnounce(connected && status === 'error' ? t('status.error') : null);

  return {
    connected,
    planStatus: status === 'ready' ? null : status,
    onRetry: reload,
    ...texts,
    error: error && t(error === 'network' ? 'errors.saveNetwork' : connected ? 'appleHealth.syncFailed' : 'appleHealth.connectFailed'),
    syncing,
    onConnect: connect,
    onLater: () => {
      later();
      onClose();
    },
    onSyncNow: hasPlan ? syncNow : undefined,
    onStop: () =>
      Alert.alert(t('appleHealth.stopTitle'), t('appleHealth.stopNote'), [
        { text: t('profileTab.cancel'), style: 'cancel' },
        { text: t('appleHealth.stop'), style: 'destructive', onPress: stop },
      ]),
    onClose,
  };
}
