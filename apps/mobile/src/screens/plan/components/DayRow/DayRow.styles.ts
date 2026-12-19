import { StyleSheet } from 'react-native-unistyles';

import type { Zone } from '@/components';
import { maxFontScale } from '@/theme/themes';

const WEEKDAY = 24;
const DAY = 30;
const BAR = 4;

export const styles = StyleSheet.create((theme, rt) => {
  const scale = Math.min(rt.fontScale, maxFontScale); // the date columns grow with their text
  const stacked = rt.fontScale >= theme.stackFontScale;
  return {
    row: (pressed: boolean) => ({
      minHeight: theme.size.control,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.space.sm,
      paddingHorizontal: theme.space.md,
      paddingVertical: theme.space.sm,
      backgroundColor: pressed ? theme.color.surfaceRaised : 'transparent',
    }),
    weekday: { width: WEEKDAY * scale },
    day: (today: boolean) => ({
      width: DAY * scale,
      height: DAY * scale,
      borderRadius: (DAY * scale) / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: today ? theme.color.accent : 'transparent',
    }),
    // A race has no zone: its bar is in the text color.
    bar: (zone: Zone | null) => ({
      width: BAR,
      alignSelf: 'stretch',
      borderRadius: BAR / 2,
      backgroundColor: zone ? theme.zone[zone].bg : theme.color.text,
    }),
    noBar: { width: BAR },
    // Large text: the km goes under the title, as in ListRow.
    body: {
      flex: 1,
      flexDirection: stacked ? 'column' : 'row',
      alignItems: stacked ? 'flex-start' : 'center',
      gap: stacked ? theme.space.xs : theme.space.md,
    },
    title: { flexShrink: 1, flexGrow: 1 },
    km: { alignItems: stacked ? 'flex-start' : 'flex-end' },
    run: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  };
});
