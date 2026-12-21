import { StyleSheet } from 'react-native-unistyles';

import { maxFontScale } from '@/theme/themes';

const DAY = 30;
const BADGE = 32; // a ZoneBadge's width

export const styles = StyleSheet.create((theme, rt) => {
  const scale = Math.min(rt.fontScale, maxFontScale); // the date column grows with its text
  const stacked = rt.fontScale >= theme.stackFontScale || rt.screen.width < theme.narrowScreen;
  return {
    row: (pressed: boolean) => ({
      minHeight: theme.size.control,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.space.sm,
      paddingHorizontal: theme.space.md,
      paddingVertical: stacked ? theme.space.sm : theme.space.xs,
      backgroundColor: pressed ? theme.color.surfaceRaised : 'transparent',
    }),
    // The weekday above its number, as in the week strip: beside it, a title next to a run's km would have to split a word.
    date: { width: DAY * scale, alignItems: 'center' },
    day: (today: boolean) => ({
      width: DAY * scale,
      height: DAY * scale,
      borderRadius: (DAY * scale) / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: today ? theme.color.accent : 'transparent',
    }),
    badge: { minWidth: BADGE },
    // Large text or a narrow screen: the km goes under the title, as in ListRow.
    body: {
      flex: 1,
      flexDirection: stacked ? 'column' : 'row',
      alignItems: stacked ? 'flex-start' : 'center',
      gap: stacked ? theme.space.xs : theme.space.md,
    },
    title: { flexShrink: 1, flexGrow: stacked ? 0 : 1 }, // as in ListRow
    km: { alignItems: stacked ? 'flex-start' : 'flex-end' },
    run: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  };
});
