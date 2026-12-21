import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import { appleSignInAvailable, signInWithApple, signInWithGoogle, type SignInResult } from '@/auth/auth';
import { PAGES } from '@/content/pages';

/** Sign-in screen logic: Google and Apple sign-in, its error text, and leaving the screen. */
export function useSignInScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  // A ref, not `busy`: a second tap before the next render must not start a second flow.
  const running = useRef(false);

  useEffect(() => {
    void appleSignInAvailable().then(setAppleAvailable);
  }, []);

  // Opened from a link there is no screen to go back to.
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const signIn = async (flow: () => Promise<SignInResult>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    AccessibilityInfo.announceForAccessibility(t('signIn.busy'));
    setError(null);
    const result = await flow();
    running.current = false;
    setBusy(false);
    if (result.ok) {
      // Signed in, the guard drops this screen. Today goes under the plan flow, so the runner can swipe out of it.
      router.replace('/today');
      if (next === 'create-plan') router.navigate('/create-plan');
      return;
    }
    if (result.error === 'cancelled') return; // the user chose to stop: not an error
    const message = t(result.error === 'network' ? 'errors.signInNetwork' : 'errors.signInFailed');
    setError(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  // Not returned: a press handler that hands back a promise makes the test (and the runtime) wait for the whole sign-in.
  const onGoogle = () => void signIn(signInWithGoogle);
  const onApple = () => void signIn(signInWithApple);

  const legal = (['terms', 'privacy'] as const).map((name) => ({ label: PAGES[name].title, onPress: () => router.navigate(`/page/${name}`) }));

  return { busy, error, appleAvailable, onApple, onGoogle, onLater: leave, legal };
}
