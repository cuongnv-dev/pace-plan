import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ActionBar, AppText, Button, ListRow, ScreenHeader, Section, SessionCard, StatusView } from '@/components';

import { UpdateBanner } from './components/UpdateBanner/UpdateBanner';
import { WeekStrip } from './components/WeekStrip/WeekStrip';
import { styles } from './TodayScreen.styles';
import { useTodayScreen } from './useTodayScreen';

export default function TodayScreen() {
  const { t } = useTranslation();
  const { listKey, status, onRetry, onUpdate, kind, note, card, week, runs, onOpenDay, onConnectHealth, onSyncFailed, onCreatePlan } = useTodayScreen();
  if (status) {
    return (
      <View style={styles.screen}>
        <StatusView status={status} onRetry={onRetry} />
      </View>
    );
  }
  const noSession = kind === 'noPlan' || kind === 'finished';
  return (
    <View style={styles.screen}>
      {/* "automatic" clears the floating tab bar: without an ActionBar the content scrolls behind it.
          The key: see useListKey. */}
      <ScrollView key={listKey} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <ScreenHeader title={t(kind === 'rest' ? 'today.rest' : 'today.title')} description={note} />
        {onUpdate ? <UpdateBanner onUpdate={onUpdate} /> : null}
        {week ? <WeekStrip week={week} onOpenDay={onOpenDay} /> : null}
        {card ? (
          <View style={styles.session}>
            <View style={styles.sessionTitle}>
              <AppText variant="caption" tone="muted" accessibilityRole="header">
                {t(kind === 'rest' ? 'today.next' : 'today.session')}
              </AppText>
            </View>
            <SessionCard {...card} />
          </View>
        ) : null}
        {runs.length ? (
          <Section title={t('today.runs')}>
            {runs.map(({ id, title, detail, label, onPress }) => (
              <ListRow key={id} label={title} detail={detail} accessibilityLabel={label} onPress={onPress} />
            ))}
          </Section>
        ) : null}
        {onConnectHealth ? (
          <Section>
            <ListRow label={t('appleHealth.offer')} detail={t('appleHealth.offerNote')} onPress={onConnectHealth} />
          </Section>
        ) : null}
        {onSyncFailed ? (
          <Section>
            <ListRow label={t('today.syncFailed')} onPress={onSyncFailed} />
          </Section>
        ) : null}
      </ScrollView>
      {noSession ? (
        <ActionBar>
          <Button label={t('today.createPlan')} onPress={onCreatePlan} />
        </ActionBar>
      ) : null}
    </View>
  );
}
