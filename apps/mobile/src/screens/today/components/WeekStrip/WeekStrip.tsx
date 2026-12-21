import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { AppText, Section, ZoneBadge } from '@/components';
import type { PlanDayView, PlanWeekView } from '@/data/planWeeks.logic';
import { spokenText } from '@/i18n/spoken.logic';

import { CHECK, styles } from './WeekStrip.styles';

export type WeekStripProps = { week: PlanWeekView; onOpenDay: (date: string) => void };

/** The current week, Monday to Sunday: a zone badge on each day with a session, a flag on the race; below it, the km run that day and a check mark when the session has its run. A day with either opens. */
export function WeekStrip({ week, onOpenDay }: WeekStripProps) {
  const { t } = useTranslation();
  const { theme } = useUnistyles(); // the symbol takes a color prop, not a style
  const cell = ({ weekday, day, isToday, outside, session, runKm, tied }: PlanDayView) => (
    <>
      <AppText variant="caption" tone="muted">
        {weekday}
      </AppText>
      <View style={styles.day(isToday)}>
        <AppText variant="number" tone={isToday ? 'onAccent' : outside ? 'muted' : undefined}>
          {day}
        </AppText>
      </View>
      {/* A rest day keeps the space, so the columns line up. */}
      <View style={styles.mark}>{session ? <ZoneBadge zone={session.zone} /> : null}</View>
      {runKm ? (
        <>
          {/* Without the mark its space stays, so the km line up. */}
          <View style={styles.check}>{tied ? <SymbolView name="checkmark" size={CHECK} weight="bold" tintColor={theme.color.text} /> : null}</View>
          {/* No " km": at large text it does not fit the column. The spoken label has it. */}
          <AppText variant="caption">{runKm}</AppText>
        </>
      ) : null}
    </>
  );
  return (
    <Section title={`${week.title} · ${week.total}`}>
      <View style={styles.week}>
        {week.days.map((d) =>
          d.opens ? (
            <Pressable
              key={d.date}
              accessibilityRole="button"
              accessibilityLabel={d.label}
              onPress={() => onOpenDay(d.date)}
              style={({ pressed }) => styles.cell(pressed)}
            >
              {cell(d)}
            </Pressable>
          ) : (
            <View key={d.date} accessible accessibilityLabel={d.label} style={styles.cell(false)}>
              {cell(d)}
            </View>
          ),
        )}
      </View>
      {week.done ? (
        <View style={styles.done}>
          <AppText accessibilityLabel={spokenText(week.done, t)}>{week.done}</AppText>
        </View>
      ) : null}
    </Section>
  );
}
