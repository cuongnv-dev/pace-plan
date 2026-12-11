import { Text, View } from 'react-native';

import { styles } from './ZoneBadge.styles';

// shortcut: local zone type until core exports one (Plan 1 Task 5, ZonePaces); switch to it then.
export type Zone = 'E' | 'M' | 'T' | 'I' | 'R';

/** Zone color with its letter always shown (spec 10: zones readable without color vision). */
export function ZoneBadge({ zone }: { zone: Zone }) {
  const s = styles.useVariants({ zone }); // Metro integration: use the returned styles
  return (
    <View style={s.badge}>
      <Text style={s.letter}>{zone}</Text>
    </View>
  );
}
