import { StyleSheet } from 'react-native-unistyles';

import { maxFontScale } from '@/theme/themes';

const DAY = 30;
const MARK = 32; // a ZoneBadge's height
export const CHECK = 14;

export const styles = StyleSheet.create((theme, rt) => {
  // The day circle grows with its number, but never over the next day: at most a seventh of the card.
  const day = Math.min(DAY * Math.min(rt.fontScale, maxFontScale), (rt.screen.width - 2 * theme.space.md) / 7);
  return {
    week: { flexDirection: 'row', paddingVertical: theme.space.sm, paddingHorizontal: rt.screen.width < theme.narrowScreen ? 0 : theme.space.xs }, // seven days need all of a narrow screen
    cell: (pressed: boolean) => ({
      flex: 1,
      alignItems: 'center',
      gap: theme.space.xs,
      paddingVertical: theme.space.xs,
      borderRadius: theme.radius.sm,
      backgroundColor: pressed ? theme.color.surfaceRaised : 'transparent',
    }),
    day: (today: boolean) => ({
      width: day,
      height: day,
      borderRadius: day / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: today ? theme.color.accent : 'transparent',
    }),
    mark: { minHeight: MARK, justifyContent: 'center' },
    check: { minHeight: CHECK },
    done: { paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm },
  };
});
