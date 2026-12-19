import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import { signInWithGoogle } from '@/auth/auth';
import { PAGES } from '@/content/pages';
import { getPendingResult } from '@/data/pendingResult';

/** Sign-in screen logic: Google sign-in, its error text, and leaving the screen. */
export function useSignInScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Opened from a link there is no screen to go back to.
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const onGoogle = async () => {
    setBusy(true);
    setError(null);
    const result = await signInWithGoogle();
    setBusy(false);
    if (result.ok) {
      // Signed in, the guard drops this screen. Today goes under the plan flow, so the runner can swipe out of it.
      router.replace('/today');
      if (getPendingResult()) router.navigate('/create-plan');
      return;
    }
    if (result.error === 'cancelled') return; // the user chose to stop: not an error
    const message = t(result.error === 'network' ? 'errors.signInNetwork' : 'errors.signInFailed');
    setError(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  const legal = (['terms', 'privacy'] as const).map((name) => ({ label: PAGES[name].title, onPress: () => router.navigate(`/page/${name}`) }));

  return { busy, error, onGoogle, onLater: leave, legal };
}
