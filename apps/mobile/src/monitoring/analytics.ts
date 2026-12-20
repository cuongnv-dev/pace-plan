import 'expo-sqlite/localStorage/install';

import PostHog from 'posthog-react-native';
import { AppState } from 'react-native';

type UsageEvent = 'app_opened' | 'plan_created' | 'vdot_updated' | 'health_synced' | 'session_matched';

let client: PostHog | null = null;

/** Anonymous usage counts (spec 12). No properties and no identify: nothing a runner entered can reach PostHog. */
export function track(event: UsageEvent): void {
  try {
    client?.capture(event);
  } catch {
    // A save that worked must not fail because it could not be counted.
  }
}

/** Account deletion: the next event gets a new anonymous id. Events already waiting to be sent keep the old one. */
export function forgetInstall(): void {
  client?.reset();
}

export function startAnalytics(): void {
  const key = process.env.EXPO_PUBLIC_POSTHOG_KEY;
  if (!key || client) return;
  try {
    client = new PostHog(key, {
      host: 'https://eu.i.posthog.com',
      customStorage: localStorage,
      personProfiles: 'never',
      disableGeoip: true,
      captureAppLifecycleEvents: false,
      preloadFeatureFlags: false,
      disableRemoteFeatureFlags: true,
      disableSurveys: true,
      enableSessionReplay: false,
      disabled: __DEV__,
    });
    track('app_opened');
    // Control Center and the Google sheet only make the app inactive: an open is a return from the background.
    let wasInBackground = false;
    AppState.addEventListener('change', (state) => {
      if (state === 'background') wasInBackground = true;
      else if (state === 'active' && wasInBackground) {
        wasInBackground = false;
        track('app_opened');
      }
    });
  } catch {
    // Counting must never stop the app from starting.
  }
}
