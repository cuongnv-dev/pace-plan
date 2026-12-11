import { ThemeProvider } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useTranslation } from 'react-i18next';

import { navigationTheme } from '@/theme/navigationTheme';
import { dark } from '@/theme/themes';

export default function RootLayout() {
  const { t } = useTranslation();
  return (
    <ThemeProvider value={navigationTheme}>
      <NativeTabs tintColor={dark.color.accent}>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>{t('tabs.pace')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    </ThemeProvider>
  );
}
