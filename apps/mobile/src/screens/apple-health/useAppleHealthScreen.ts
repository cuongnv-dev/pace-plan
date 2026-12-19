import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { useHealthSync } from '@/data/HealthSyncProvider';
import { usePlanData } from '@/data/PlanDataProvider';
import { formatDate } from '@/i18n/formatDate';
import { toIsoDate, toTime } from '@/i18n/isoDate';

/** Apple Health: what is read before connecting; then the last sync, "sync now" and "stop". */
export function useAppleHealthScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { status, data, reload } = usePlanData();
  const { connection, syncing, error, syncedAt, connect, later, stop, syncNow } = useHealthSync();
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
    if (!hasPlan) return t('appleHealth.noPlan');
    // iOS never says that access was refused: it looks like no runs.
    return syncedAt && !syncing && !error && !data.runs.length ? t('appleHealth.noRuns') : null;
  };

  return {
    connected: connection === 'on',
    planStatus: status === 'ready' ? null : status,
    onRetry: reload,
    lastSync: lastSync(),
    hint: hint(),
    error: error && t(error === 'network' ? 'errors.saveNetwork' : connection === 'on' ? 'appleHealth.syncFailed' : 'appleHealth.connectFailed'),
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
