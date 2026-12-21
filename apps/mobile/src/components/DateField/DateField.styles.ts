import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme, rt) => {
  const stacked = rt.fontScale >= theme.stackFontScale || rt.screen.width < theme.narrowScreen;
  return {
    container: { gap: theme.space.sm },
    row: {
      minHeight: theme.size.control,
      // Large text or a narrow screen: the native picker no longer fits beside the label, so it goes below it.
      flexDirection: stacked ? 'column' : 'row',
      alignItems: stacked ? 'flex-start' : 'center',
      justifyContent: 'space-between',
      gap: theme.space.sm,
      paddingHorizontal: theme.space.md,
      paddingVertical: theme.space.sm,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.surface,
    },
  };
});
