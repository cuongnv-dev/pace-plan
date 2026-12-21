import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ActionBar, AppText, Button, FieldError, ListRow, Loading, ScreenHeader, Section } from '@/components';

import { styles } from './AppleHealthScreen.styles';
import { useAppleHealthScreen } from './useAppleHealthScreen';

export default function AppleHealthScreen() {
  const { t } = useTranslation();
  const { connected, planStatus, onRetry, lastSync, hint, error, syncing, onConnect, onLater, onSyncNow, onStop, onClose } = useAppleHealthScreen();
  if (!connected) {
    return (
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader title={t('appleHealth.title')} description={t('appleHealth.consent')} />
          <AppText tone="muted">{t('appleHealth.watches')}</AppText>
          <AppText tone="muted">{t('appleHealth.range')}</AppText>
          <AppText tone="muted">{t('appleHealth.noDistance')}</AppText>
        </ScrollView>
        <ActionBar>
          {error ? <FieldError text={error} /> : null}
          <Button label={t('appleHealth.connect')} onPress={onConnect} />
          <Button label={t('appleHealth.later')} onPress={onLater} variant="secondary" />
        </ActionBar>
      </View>
    );
  }
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader title={t('appleHealth.title')} />
        {hint ? <AppText>{hint}</AppText> : null}
        {/* Not a full-screen StatusView: stopping works without the plan data. */}
        {planStatus === 'loading' ? <Loading label={t('status.loading')} /> : null}
        {planStatus === 'error' ? (
          <Section>
            <ListRow label={t('status.error')} detail={t('status.retry')} onPress={onRetry} chevron={false} />
          </Section>
        ) : null}
        <Section>
          <ListRow label={t('appleHealth.on')} detail={lastSync} />
          <ListRow label={t('appleHealth.stop')} onPress={onStop} chevron={false} tone="danger" />
        </Section>
        <AppText tone="muted">{t('appleHealth.noDistance')}</AppText>
      </ScrollView>
      <ActionBar>
        {error ? <FieldError text={error} /> : null}
        {onSyncNow ? <Button label={t('appleHealth.syncNow')} onPress={onSyncNow} loading={syncing} /> : null}
        <Button label={t('appleHealth.close')} onPress={onClose} variant="secondary" />
      </ActionBar>
    </View>
  );
}
