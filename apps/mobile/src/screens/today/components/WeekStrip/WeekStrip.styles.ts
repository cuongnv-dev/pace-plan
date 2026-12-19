import { StyleSheet } from 'react-native-unistyles';

import { maxFontScale } from '@/theme/themes';

const DAY = 30;
const MARK = 32; // a ZoneBadge's height

export const styles = StyleSheet.create((theme, rt) => {
  const scale = Math.min(rt.fontScale, maxFontScale); // the day circle grows with its number
  return {
    week: { flexDirection: 'row', paddingVertical: theme.space.sm, paddingHorizontal: theme.space.xs },
    cell: (pressed: boolean) => ({
      flex: 1,
      alignItems: 'center',
      gap: theme.space.xs,
      paddingVertical: theme.space.xs,
      borderRadius: theme.radius.sm,
      backgroundColor: pressed ? theme.color.surfaceRaised : 'transparent',
    }),
    day: (today: boolean) => ({
      width: DAY * scale,
      height: DAY * scale,
      borderRadius: (DAY * scale) / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: today ? theme.color.accent : 'transparent',
    }),
    mark: { minHeight: MARK, justifyContent: 'center' },
    run: { paddingHorizontal: theme.space.xs }, // large text shrinks to the column; this keeps two days' km apart
    done: { paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm },
    race: { width: MARK, height: MARK, borderRadius: theme.radius.sm, backgroundColor: theme.color.text },
  };
});
