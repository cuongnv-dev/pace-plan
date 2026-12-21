import { Pressable, View } from 'react-native';

import { AppText } from '../AppText/AppText';
import { styles } from './ChipGroup.styles';

export type ChipOption<T extends string> = {
  readonly value: T;
  readonly label: string;
  /** Said by VoiceOver in place of a label it reads badly ("HM", "4–5 tuần"). */
  readonly spoken?: string;
};

export type ChipGroupProps<T extends string> = {
  /** Read by VoiceOver for the group. */
  label: string;
  options: readonly ChipOption<T>[];
  /** null: nothing answered yet, no chip is selected. */
  value: T | null;
  onChange: (value: T) => void;
};

/** Pick one of a few options (distance, difficulty): a row of pills that wraps. */
export function ChipGroup<T extends string>({ label, options, value, onChange }: ChipGroupProps<T>) {
  return (
    <View style={styles.container}>
      {/* Visible label: iOS does not read a label on a non-focusable container. */}
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.group}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.spoken}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => styles.chip(selected, pressed)}
          >
            <AppText variant="headline" tone={selected ? 'onAccent' : undefined}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
      </View>
    </View>
  );
}
