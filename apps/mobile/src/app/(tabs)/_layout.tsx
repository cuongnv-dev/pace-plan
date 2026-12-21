import { NativeTabs } from 'expo-router/native-tabs';
import { useTranslation } from 'react-i18next';
import { useUnistyles } from 'react-native-unistyles';

import { systemDrawsBars } from '@/theme/systemBars';

// Tabs are ordered by file name otherwise (pace first): the app opens on Today (D4b).
export const unstable_settings = { anchor: 'today' };

export default function TabsLayout() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  // Without these iOS 18 leaves the bar transparent at the end of a list, and its own grey is under 4.5:1 on our surface.
  const bar = systemDrawsBars()
    ? undefined
    : {
        backgroundColor: theme.color.surface,
        disableTransparentOnScrollEdge: true,
        iconColor: { default: theme.color.textMuted, selected: theme.color.accent },
        labelStyle: { default: { color: theme.color.textMuted }, selected: { color: theme.color.accent } },
      };
  return (
    <NativeTabs tintColor={theme.color.accent} {...bar}>
      <NativeTabs.Trigger name="today">
        <NativeTabs.Trigger.Label>{t('tabs.today')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="figure.run" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="plan">
        <NativeTabs.Trigger.Label>{t('tabs.plan')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="pace">
        <NativeTabs.Trigger.Label>{t('tabs.pace')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="speedometer" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>{t('tabs.profile')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.crop.circle" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
