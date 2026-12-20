import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ListRow, Loading, ScreenHeader, Section } from '@/components';

import { styles } from './ProfileScreen.styles';
import { useProfileScreen } from './useProfileScreen';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { listKey, status, onRetry, personal, goal, onNewPlan, appleHealth, help, legal, onSignOut, onDeleteAccount } = useProfileScreen();
  return (
    <View style={styles.screen}>
      {/* "automatic" clears the floating tab bar: without an ActionBar the content scrolls behind it.
          The key: see useListKey. */}
      <ScrollView key={listKey} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <ScreenHeader title={t('profileTab.title')} />
        {/* Not a full-screen StatusView: the pages and signing out work without the data. */}
        {status ? (
          status === 'loading' ? (
            <Loading label={t('status.loading')} />
          ) : (
            <Section>
              <ListRow label={t('status.error')} detail={t('status.retry')} onPress={onRetry} chevron={false} />
            </Section>
          )
        ) : (
          <>
            <Section>
              <ListRow {...personal} />
            </Section>
            <Section title={t('profileTab.goal')}>
              <ListRow {...goal} />
              <ListRow label={t('profileTab.newPlan')} onPress={onNewPlan} />
            </Section>
          </>
        )}
        {appleHealth ? (
          <Section>
            <ListRow {...appleHealth} />
          </Section>
        ) : null}
        <Section title={t('profileTab.help')}>
          {help.map((link) => (
            <ListRow key={link.label} {...link} />
          ))}
        </Section>
        <Section title={t('profileTab.legal')}>
          {legal.map((link) => (
            <ListRow key={link.label} {...link} />
          ))}
        </Section>
        <Section title={t('profileTab.account')}>
          <ListRow label={t('profileTab.signOut')} onPress={onSignOut} chevron={false} />
          <ListRow label={t('profileTab.deleteAccount')} onPress={onDeleteAccount} tone="danger" />
        </Section>
      </ScrollView>
    </View>
  );
}
