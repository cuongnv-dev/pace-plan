import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ActionBar, AppText, Button, ScreenHeader, StatusView } from '@/components';

import { WeekCard } from './components/WeekCard/WeekCard';
import { styles } from './PlanScreen.styles';
import { usePlanScreen } from './usePlanScreen';

export default function PlanScreen() {
  const { t } = useTranslation();
  const { status, onRetry, listKey, summary, weeks, scrollRef, insets, onCurrentWeekLayout, onOpenDay, onCreatePlan } = usePlanScreen();
  if (status) {
    return (
      <View style={styles.screen}>
        <StatusView status={status} onRetry={onRetry} />
      </View>
    );
  }
  return (
    <View style={styles.screen}>
      {/* Padding clears the tab bar, not iOS: scrollTo ignores an inset that iOS adds. */}
      <ScrollView key={listKey} ref={scrollRef} contentInsetAdjustmentBehavior="never" contentContainerStyle={styles.content(insets.top, insets.bottom)}>
        <ScreenHeader title={t('plan.title')} description={summary ? undefined : t('today.noPlan')} />
        {summary ? (
          <View style={styles.summary}>
            <AppText variant="headline">{summary.name}</AppText>
            <AppText tone="muted" accessibilityLabel={summary.spokenRace}>
              {summary.race}
            </AppText>
            <AppText tone="muted">{summary.volume}</AppText>
          </View>
        ) : null}
        {weeks.map((week) => (
          // A new card when it becomes the current week: only a new one reports its place.
          <WeekCard key={`${week.index}-${week.isCurrent}`} week={week} onLayout={week.isCurrent ? onCurrentWeekLayout : undefined} onOpenDay={onOpenDay} />
        ))}
      </ScrollView>
      {summary ? null : (
        <ActionBar>
          <Button label={t('today.createPlan')} onPress={onCreatePlan} />
        </ActionBar>
      )}
    </View>
  );
}
