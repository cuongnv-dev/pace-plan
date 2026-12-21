import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { signOut } from '@/auth/auth';
import { PAGES, type PageName } from '@/content/pages';
import { useHealthSync } from '@/data/HealthSyncProvider';
import { usePlanData } from '@/data/PlanDataProvider';
import { useAnnounce } from '@/hooks/useAnnounce';
import { useListKey } from '@/hooks/useListKey';
import { spokenText } from '@/i18n/spoken.logic';

import { goalView, personalLines } from './profile.logic';

/** Profile tab: the personal data, the goal, the reading pages and the account. */
export function useProfileScreen() {
  const { t } = useTranslation();
  const listKey = useListKey();
  const router = useRouter();
  const { status, data, reload } = usePlanData();
  const { available, connection } = useHealthSync();
  // navigate, not push: a double tap must not open a screen twice.
  const pageLinks = (names: PageName[]) => names.map((name) => ({ label: PAGES[name].title, onPress: () => router.navigate(`/page/${name}`) }));
  const toCreatePlan = () => router.navigate('/create-plan');

  useAnnounce(status === 'error' ? t('status.error') : null);
  const goal = goalView(data?.active ?? null, t);

  const personalCard = () => {
    const lines = personalLines(data?.profile ?? null, t);
    if (!lines.length) return { label: t('profileTab.addPersonal') };
    return { label: lines[0], detail: lines[1], accessibilityLabel: [t('personalInfo.title'), ...lines].join('. ') };
  };

  return {
    listKey,
    status: status === 'ready' ? null : status,
    onRetry: reload,
    personal: { ...personalCard(), onPress: () => router.navigate('/personal-info') },
    goal: { ...goal, accessibilityLabel: spokenText([goal.label, goal.detail].filter(Boolean).join(', '), t) },
    onNewPlan: () => {
      if (!data?.active) return toCreatePlan();
      Alert.alert(t('profileTab.newPlan'), t('profileTab.newPlanNote'), [
        { text: t('profileTab.cancel'), style: 'cancel' },
        { text: t('createPlan.next'), onPress: toCreatePlan },
      ]);
    },
    appleHealth: available
      ? {
          label: t('appleHealth.title'),
          detail: t(connection === 'on' ? 'appleHealth.on' : 'appleHealth.off'),
          onPress: () => router.navigate('/apple-health'),
        }
      : null,
    help: pageLinks(['help', 'method', 'health', 'about']),
    legal: pageLinks(['terms', 'privacy']),
    onSignOut: signOut,
    onDeleteAccount: () => router.navigate('/delete-account'),
  };
}
