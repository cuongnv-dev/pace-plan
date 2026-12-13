import { Stack, ThemeProvider } from 'expo-router';

import { SessionProvider } from '@/auth/SessionProvider';
import { navigationTheme } from '@/theme/navigationTheme';

// No tab bar before the runner signs in or creates a plan (owner 2026-12-11); NativeTabs come back then.
export default function RootLayout() {
  return (
    <SessionProvider>
      <ThemeProvider value={navigationTheme}>
        <Stack screenOptions={{ headerShown: false }} />
      </ThemeProvider>
    </SessionProvider>
  );
}
