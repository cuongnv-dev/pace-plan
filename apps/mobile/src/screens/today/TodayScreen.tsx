import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ActionBar, AppText, Button, ListRow, ScreenHeader, Section, SessionCard, StatusView } from '@/components';

import { RunPrompt } from './components/RunPrompt/RunPrompt';
import { WeekStrip } from './components/WeekStrip/WeekStrip';
import { styles } from './TodayScreen.styles';
import { useTodayScreen } from './useTodayScreen';

export default function TodayScreen() {
  const { t } = useTranslation();
  const { listKey, status, onRetry, kind, runPrompt, card, week, onOpenDay, onConnectHealth, onCreatePlan } = useTodayScreen();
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
        <ScreenHeader title={t(kind === 'rest' ? 'today.rest' : 'today.title')} description={noSession ? t(`today.${kind}`) : undefined} />
        {runPrompt ? <RunPrompt {...runPrompt} /> : null}
        {week ? <WeekStrip week={week} onOpenDay={onOpenDay} /> : null}
        {card ? (
          <>
            <View style={styles.next}>
              {kind === 'rest' ? (
                <View style={styles.nextTitle}>
                  <AppText variant="caption" tone="muted" accessibilityRole="header">
                    {t('today.next')}
                  </AppText>
                </View>
              ) : null}
              <SessionCard {...card} />
            </View>
            <AppText variant="caption" tone="muted">
              {t('today.heatNote')}
            </AppText>
          </>
        ) : null}
        {onConnectHealth ? (
          <Section>
            <ListRow label={t('appleHealth.offer')} detail={t('appleHealth.offerNote')} onPress={onConnectHealth} />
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
