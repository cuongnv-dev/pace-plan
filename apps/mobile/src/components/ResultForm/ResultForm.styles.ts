import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme, rt) => ({
  form: { gap: theme.space.md },
  dateRow: {
    minHeight: theme.size.control,
    // Large text: the native picker no longer fits beside the label, so it goes below it.
    flexDirection: rt.fontScale >= theme.stackFontScale ? 'column' : 'row',
    alignItems: rt.fontScale >= theme.stackFontScale ? 'flex-start' : 'center',
    justifyContent: 'space-between',
    gap: theme.space.sm,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.sm,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.color.surface,
  },
}));
