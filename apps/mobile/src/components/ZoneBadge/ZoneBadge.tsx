import type { ZonePaces } from '@paceplan/core';
import { SymbolView } from 'expo-symbols';
import { Text, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { maxFontScale } from '@/theme/themes';

import { styles } from './ZoneBadge.styles';

export type Zone = keyof ZonePaces;

/** Zone color with its letter always shown (spec 10: zones readable without color vision). `zone` null = the race, which has none: a checkered flag. */
export function ZoneBadge({ zone }: { zone: Zone | null }) {
  const { theme } = useUnistyles(); // the symbol takes a color prop, not a style
  const s = styles.useVariants({ zone: zone ?? 'race' }); // Metro integration: use the returned styles
  return (
    <View style={s.badge}>
      {zone ? (
        <Text maxFontSizeMultiplier={maxFontScale} style={s.letter}>
          {zone}
        </Text>
      ) : (
        <SymbolView name="flag.checkered" size={20} tintColor={theme.color.bg} />
      )}
    </View>
  );
}
