import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from '../AppText/AppText';
import { styles } from './Section.styles';

export type SectionProps = { title?: string; children: ReactNode };

/** iOS grouped list: muted title above a card, hairlines between its rows (a Fragment child is one row). */
export function Section({ title, children }: SectionProps) {
  const rows = Children.toArray(children);
  return (
    <View style={styles.section}>
      {title ? (
        <View style={styles.title}>
          <AppText variant="caption" tone="muted" accessibilityRole="header">
            {title}
          </AppText>
        </View>
      ) : null}
      <View style={styles.card}>
        {rows.map((row, i) => (
          // toArray keys stay stable when a conditional row appears, so later rows keep their state (focus).
          <Fragment key={isValidElement(row) && row.key != null ? row.key : i}>
            {i > 0 ? <View style={styles.separator} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}
