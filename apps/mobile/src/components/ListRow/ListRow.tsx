import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { AppText } from '../AppText/AppText';
import { styles } from './ListRow.styles';

export type ListRowProps = {
  label: string;
  /** Muted second line under the label (a date, a short explanation). */
  detail?: string;
  /** Right-aligned value, already formatted (`4:52 /km`). Extra facts (km/h, a sentence) go in `detail`. */
  value?: string;
  /** Spoken label, formatted by the screen hook; default: the texts in order. */
  accessibilityLabel?: string;
  /** Shown before the label, e.g. a ZoneBadge. */
  leading?: ReactNode;
  /** Makes the row a button. */
  onPress?: () => void;
  /** The chevron of a button row (default true); false when it acts at once instead of opening a screen. */
  chevron?: boolean;
  /** A button row the runner picks: a filled mark when picked, an empty one when not. Replaces the chevron. */
  selected?: boolean;
  disabled?: boolean;
  /** `danger` colors the label of a destructive row. */
  tone?: 'danger';
};

/** One row of a Section; VoiceOver reads it as one element. */
export function ListRow({ label, detail, value, leading, accessibilityLabel, onPress, chevron = true, selected, disabled = false, tone }: ListRowProps) {
  const { theme } = useUnistyles(); // the symbol takes a color prop, not a style
  const content = (
    <>
      {leading}
      <View style={styles.body}>
        <View style={styles.text}>
          <AppText tone={tone}>{label}</AppText>
          {detail ? (
            <AppText variant="caption" tone="muted">
              {detail}
            </AppText>
          ) : null}
        </View>
        {value ? <AppText variant="number">{value}</AppText> : null}
      </View>
    </>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} style={styles.row(false)}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => styles.row(pressed || disabled)}
    >
      {content}
      {/* Hidden: React Native would add the symbol's own name ("Forward") to the spoken label. */}
      {selected !== undefined ? (
        <SymbolView
          accessibilityElementsHidden
          name={selected ? 'checkmark.circle.fill' : 'circle'}
          size={24}
          tintColor={selected ? theme.color.accent : theme.color.borderStrong}
        />
      ) : chevron ? (
        <SymbolView accessibilityElementsHidden name="chevron.right" size={16} tintColor={theme.color.textMuted} />
      ) : null}
    </Pressable>
  );
}
