import { Pressable, View } from 'react-native';

import { AppText } from '@/components';

import { styles } from './PlanOption.styles';

export type PlanOptionProps = {
  name: string;
  description: string;
  /** The plan's size, one line each. */
  size: string[];
  checked: boolean;
  onPress: () => void;
  /** Suggested plan only: the tag and why it fits. */
  tag?: string;
  reasons?: string[];
  /** Other plans: why this one is not the main choice. */
  notMain?: string | null;
  /** What to know before choosing this plan, suggested or not. */
  warning?: string | null;
};

/** One FM plan as a radio card (spec 7.3). */
export function PlanOption({ name, description, size, checked, onPress, tag, reasons = [], notMain, warning }: PlanOptionProps) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked }} onPress={onPress} style={({ pressed }) => styles.card(checked, pressed)}>
      <View style={styles.top}>
        <View style={styles.name}>
          <AppText variant="headline">{name}</AppText>
        </View>
        <View style={styles.mark(checked)}>{checked ? <View style={styles.dot} /> : null}</View>
      </View>
      {tag ? (
        <View style={styles.tag}>
          <AppText variant="caption">{tag}</AppText>
        </View>
      ) : null}
      <AppText tone="muted">{description}</AppText>
      {size.map((line) => (
        <AppText key={line}>{line}</AppText>
      ))}
      {reasons.map((r) => (
        <AppText key={r} variant="caption">
          {r}
        </AppText>
      ))}
      {notMain ? (
        <AppText variant="caption" tone="warning">
          {notMain}
        </AppText>
      ) : null}
      {warning ? (
        <AppText variant="caption" tone="warning">
          {warning}
        </AppText>
      ) : null}
    </Pressable>
  );
}
