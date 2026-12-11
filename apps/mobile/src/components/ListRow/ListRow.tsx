import type { ReactNode } from 'react';
import { View } from 'react-native';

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
};

/** One row of a Section; VoiceOver reads it as one element. */
export function ListRow({ label, detail, value, leading, accessibilityLabel }: ListRowProps) {
  return (
    <View accessible accessibilityLabel={accessibilityLabel} style={styles.row}>
      {leading}
      <View style={styles.body}>
        <View style={styles.text}>
          <AppText>{label}</AppText>
          {detail ? (
            <AppText variant="caption" tone="muted">
              {detail}
            </AppText>
          ) : null}
        </View>
        {value ? <AppText variant="number">{value}</AppText> : null}
      </View>
    </View>
  );
}
