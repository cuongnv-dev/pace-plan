import { Settings } from 'react-native';

/** The `-e2eToken <jwt>` launch argument (iOS puts launch arguments in UserDefaults). Null outside E2E builds, so a shipped app ignores it. */
export function e2eToken(): string | null {
  if (process.env.EXPO_PUBLIC_E2E !== '1') return null;
  const token = Settings.get('e2eToken');
  return typeof token === 'string' && token ? token : null;
}
