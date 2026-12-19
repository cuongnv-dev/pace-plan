import { NativeTabs } from 'expo-router/native-tabs';
import { useTranslation } from 'react-i18next';
import { useUnistyles } from 'react-native-unistyles';

// Tabs are ordered by file name otherwise (pace first): the app opens on Today (D4b).
export const unstable_settings = { anchor: 'today' };

export default function TabsLayout() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  return (
    <NativeTabs tintColor={theme.color.accent}>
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
