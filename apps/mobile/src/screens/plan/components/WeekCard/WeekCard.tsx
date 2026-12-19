import { View, type LayoutChangeEvent } from 'react-native';

import { AppText, Section } from '@/components';
import type { PlanWeekView } from '@/data/planWeeks.logic';

import { DayRow } from '../DayRow/DayRow';
import { styles } from './WeekCard.styles';

export type WeekCardProps = { week: PlanWeekView; onOpenDay: (date: string) => void; onLayout?: (e: LayoutChangeEvent) => void };

/** One week of the plan with all its days open (D5j); the current week is outlined. */
export function WeekCard({ week, onOpenDay, onLayout }: WeekCardProps) {
  return (
    <View onLayout={onLayout} style={styles.outline(week.isCurrent)}>
      <Section>
        <View accessible accessibilityRole="header" accessibilityLabel={week.label} style={styles.header}>
          <View style={styles.top}>
            <AppText variant="headline">{week.range}</AppText>
            {[week.title, ...week.tags].map((tag) => (
              <View key={tag} style={styles.tag}>
                <AppText variant="caption">{tag}</AppText>
              </View>
            ))}
          </View>
          <AppText tone="muted">{week.total}</AppText>
          {week.done ? <AppText>{week.done}</AppText> : null}
        </View>
        {week.days.map((day) => (
          <DayRow key={day.date} day={day} onOpenDay={onOpenDay} />
        ))}
      </Section>
    </View>
  );
}
