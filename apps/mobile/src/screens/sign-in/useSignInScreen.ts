import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import { signInWithGoogle } from '@/auth/auth';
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
    // Signed in, the guard drops this screen: go on to the plan flow with the carried result, or to Today.
    if (result.ok) return router.replace(getPendingResult() ? '/create-plan' : '/today');
    if (result.error === 'cancelled') return; // the user chose to stop: not an error
    const message = t(result.error === 'network' ? 'errors.signInNetwork' : 'errors.signInFailed');
    setError(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  return { busy, error, onGoogle, onLater: leave };
}
