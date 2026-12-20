import { checkForUpdateAsync, fetchUpdateAsync, reloadAsync, useUpdates } from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

const LOOK_EVERY_MS = 60 * 60 * 1000;

/**
 * A way to restart into a new version once it is downloaded, else undefined. The updater itself looks at launch;
 * this also looks when the app comes back to the front, as iOS can keep it open for days.
 */
export function useAppUpdate(): (() => void) | undefined {
  const { isUpdatePending } = useUpdates();
  useEffect(() => {
    let lookedAt = Date.now();
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active' || Date.now() - lookedAt < LOOK_EVERY_MS) return;
      lookedAt = Date.now();
      try {
        if ((await checkForUpdateAsync()).isAvailable) await fetchUpdateAsync();
      } catch {
        lookedAt = 0; // offline, or a development build: the next return looks again
      }
    });
    return () => sub.remove();
  }, []);
  // If the restart fails, the new version still runs at the next launch.
  return isUpdatePending ? () => void reloadAsync().catch(() => {}) : undefined;
}
