import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { AppText, ZoneBadge } from '@/components';
import type { PlanDayView } from '@/data/planWeeks.logic';

import { styles } from './DayRow.styles';

export type DayRowProps = { day: PlanDayView; onOpenDay: (date: string) => void };

/** One day of a week: one with a session or a run opens its detail, an empty one does nothing. */
export function DayRow({ day, onOpenDay }: DayRowProps) {
  const { t } = useTranslation();
  const { theme } = useUnistyles(); // the symbol takes a color prop, not a style
  const { date, weekday, isToday, outside, session, run, tied, opens, label } = day;
  const content = (
    <>
      <View style={styles.date}>
        <AppText variant="caption" tone="muted">
          {weekday}
        </AppText>
        <View style={styles.day(isToday)}>
          <AppText variant="number" tone={isToday ? 'onAccent' : outside ? 'muted' : undefined}>
            {day.day}
          </AppText>
        </View>
      </View>
      {/* A rest day keeps the space, so the titles line up. */}
      <View style={styles.badge}>{session ? <ZoneBadge zone={session.zone} /> : null}</View>
      <View style={styles.body}>
        <View style={styles.title}>
          <AppText tone={session ? undefined : 'muted'}>{session ? session.title : outside ? '–' : t('plan.rest')}</AppText>
        </View>
        {/* Not empty: its gap would push a lone title off centre. */}
        {session || run ? (
          <View style={styles.km}>
            {/* Planned km grey, run km white, as in the header of the week. */}
            {session ? (
              <AppText variant="number" tone="muted">
                {session.km}
              </AppText>
            ) : null}
            {run ? (
              <View style={styles.run}>
                {tied ? <SymbolView name="checkmark" size={14} weight="bold" tintColor={theme.color.text} /> : null}
                <AppText variant="number">{run}</AppText>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </>
  );
  if (!opens) {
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
