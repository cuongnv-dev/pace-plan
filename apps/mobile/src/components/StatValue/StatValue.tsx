import { View } from 'react-native';

import { AppText } from '../AppText/AppText';
import { styles } from './StatValue.styles';

export type StatValueProps = {
  /** Already formatted (`4:52`, `42,195`). */
  value: string;
  unit?: string;
  label: string;
  /** Spoken label when the unit reads badly ("/km"); default: "label: value unit". */
  accessibilityLabel?: string;
};

/** Big condensed number, smaller unit, muted label below: read as "label: value unit". */
export function StatValue({ value, unit, label, accessibilityLabel }: StatValueProps) {
  const spoken = accessibilityLabel ?? `${label}: ${value}${unit ? ` ${unit}` : ''}`;
  return (
    <View accessible accessibilityLabel={spoken} style={styles.stat}>
      <View style={styles.figure}>
        <AppText variant="display">{value}</AppText>
        {unit ? <AppText variant="unit" tone="muted">{unit}</AppText> : null}
      </View>
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
    </View>
  );
}
