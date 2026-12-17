import { Pressable, View } from 'react-native';

import { AppText, Section, ZoneBadge } from '@/components';
import type { PlanDayView, PlanWeekView } from '@/data/planWeeks.logic';

import { styles } from './WeekStrip.styles';

export type WeekStripProps = { week: PlanWeekView; onOpenDay: (date: string) => void };

/** The current week, Monday to Sunday: a zone badge on each day with a session, which opens it. */
export function WeekStrip({ week, onOpenDay }: WeekStripProps) {
  const cell = ({ weekday, day, isToday, outside, session }: PlanDayView) => (
    <>
      <AppText variant="caption" tone="muted">
        {weekday}
      </AppText>
      <View style={styles.day(isToday)}>
        <AppText variant="number" tone={isToday ? 'onAccent' : outside ? 'muted' : undefined}>
          {day}
        </AppText>
      </View>
      {/* The race has no zone; a rest day keeps the space, so the columns line up. */}
      <View style={styles.mark}>{session?.zone ? <ZoneBadge zone={session.zone} /> : session ? <View style={styles.race} /> : null}</View>
    </>
  );
  return (
    <Section title={`${week.title} · ${week.total}`}>
      <View style={styles.week}>
        {week.days.map((d) =>
          d.session ? (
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
    </Section>
  );
}
