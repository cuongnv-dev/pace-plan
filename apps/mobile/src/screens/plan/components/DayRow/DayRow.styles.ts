import { StyleSheet } from 'react-native-unistyles';

import { maxFontScale } from '@/theme/themes';

const WEEKDAY = 24;
const DAY = 30;
const BADGE = 32; // a ZoneBadge's width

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
    badge: { minWidth: BADGE },
    // Large text: the km goes under the title, as in ListRow. Else it goes there, on the right, only when it does not fit beside the title: no word is ever split.
    body: {
      flex: 1,
      flexDirection: stacked ? 'column' : 'row',
      flexWrap: stacked ? 'nowrap' : 'wrap',
      justifyContent: stacked ? 'flex-start' : 'flex-end',
      alignItems: stacked ? 'flex-start' : 'center',
      columnGap: theme.space.md,
      rowGap: theme.space.xs,
    },
    title: { flexShrink: 1, flexGrow: 1 },
    km: { alignItems: stacked ? 'flex-start' : 'flex-end' },
    run: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  };
});
