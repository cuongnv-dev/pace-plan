import { Stack, ThemeProvider } from 'expo-router';

import { SessionProvider, useSession } from '@/auth/SessionProvider';
import { StatusBarBackground } from '@/components';
import { HealthSyncProvider } from '@/data/HealthSyncProvider';
import { PlanDataProvider } from '@/data/PlanDataProvider';
import { navigationTheme } from '@/theme/navigationTheme';

// Tabs only after sign-in (spec 10, D4b): signed out the app is the Pace calculator plus sign-in.
function Routes() {
  const { session } = useSession();
  return (
    <PlanDataProvider userId={session?.user.id ?? null}>
      <HealthSyncProvider userId={session?.user.id ?? null}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={!session}>
            <Stack.Screen name="index" />
            <Stack.Screen name="sign-in" />
          </Stack.Protected>
          <Stack.Protected guard={!!session}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="create-plan/index" />
            <Stack.Screen name="create-plan/profile" />
            <Stack.Screen name="create-plan/plans" />
            <Stack.Screen name="create-plan/generating" />
            <Stack.Screen name="create-plan/review" />
            <Stack.Screen name="session/[date]" />
            <Stack.Screen name="run/[id]" />
            <Stack.Screen name="new-result" />
            <Stack.Screen name="personal-info" />
            <Stack.Screen name="delete-account" />
            <Stack.Screen name="apple-health" />
          </Stack.Protected>
          {/* Open to everyone. Last: when a guard closes, the stack falls back to its first screen. */}
          <Stack.Screen name="page/[name]" />
        </Stack>
      </HealthSyncProvider>
    </PlanDataProvider>
  );
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <ThemeProvider value={navigationTheme}>
        <Routes />
        <StatusBarBackground />
      </ThemeProvider>
    </SessionProvider>
  );
}
