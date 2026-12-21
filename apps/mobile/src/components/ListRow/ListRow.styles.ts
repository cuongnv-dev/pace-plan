import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme, rt) => {
  const stacked = rt.fontScale >= theme.stackFontScale || rt.screen.width < theme.narrowScreen;
  return {
    row: (pressed: boolean) => ({
      minHeight: theme.size.control,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.space.md,
      paddingHorizontal: theme.space.md,
      paddingVertical: theme.space.sm,
      opacity: pressed ? theme.opacity.pressed : 1,
    }),
    // Large text or a narrow screen: the value goes under the label instead of beside it, so neither is cut.
    body: {
      flex: 1,
      flexDirection: stacked ? 'column' : 'row',
      alignItems: stacked ? 'flex-start' : 'center',
      gap: stacked ? theme.space.xs : theme.space.md,
    },
    text: { flexShrink: 1, flexGrow: stacked ? 0 : 1, gap: 2 }, // in a column it would take the height of the row and leave its line at the top
  };
});
