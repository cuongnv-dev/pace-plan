import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components';
import type { PlanDayView } from '@/data/planWeeks.logic';

import { styles } from './DayRow.styles';

export type DayRowProps = { day: PlanDayView; onOpenDay: (date: string) => void };

/** One day of a week: a session opens its detail, a rest day does nothing. */
export function DayRow({ day, onOpenDay }: DayRowProps) {
  const { t } = useTranslation();
  const { date, weekday, isToday, outside, session, label } = day;
  const content = (
    <>
      <View style={styles.weekday}>
        <AppText variant="caption" tone="muted">
          {weekday}
        </AppText>
      </View>
      <View style={styles.day(isToday)}>
        <AppText variant="number" tone={isToday ? 'onAccent' : outside ? 'muted' : undefined}>
          {day.day}
        </AppText>
      </View>
      <View style={session ? styles.bar(session.zone) : styles.noBar} />
      <View style={styles.body}>
        <View style={styles.title}>
          <AppText tone={session ? undefined : 'muted'}>{session ? session.title : outside ? '–' : t('plan.rest')}</AppText>
        </View>
        {session ? <AppText variant="number">{session.km}</AppText> : null}
      </View>
    </>
  );
  if (!session) {
    return (
      <View accessible accessibilityLabel={label} style={styles.row(false)}>
        {content}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => onOpenDay(date)} style={({ pressed }) => styles.row(pressed)}>
      {content}
    </Pressable>
  );
}
