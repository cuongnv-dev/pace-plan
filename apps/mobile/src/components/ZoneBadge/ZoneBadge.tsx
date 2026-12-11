import type { ZonePaces } from '@paceplan/core';
import { Text, View } from 'react-native';

import { maxFontScale } from '@/theme/themes';

import { styles } from './ZoneBadge.styles';

export type Zone = keyof ZonePaces;

/** Zone color with its letter always shown (spec 10: zones readable without color vision). */
export function ZoneBadge({ zone }: { zone: Zone }) {
  const s = styles.useVariants({ zone }); // Metro integration: use the returned styles
  return (
    <View style={s.badge}>
      <Text maxFontSizeMultiplier={maxFontScale} style={s.letter}>
        {zone}
      </Text>
    </View>
  );
}
