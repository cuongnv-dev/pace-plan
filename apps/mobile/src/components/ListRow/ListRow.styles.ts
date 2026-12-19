import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme, rt) => ({
  row: (pressed: boolean) => ({
    minHeight: theme.size.control,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.sm,
    opacity: pressed ? theme.opacity.pressed : 1,
  }),
  // Large text: the value goes under the label instead of beside it, so neither is cut.
  body: {
    flex: 1,
    flexDirection: rt.fontScale >= theme.stackFontScale ? 'column' : 'row',
    alignItems: rt.fontScale >= theme.stackFontScale ? 'flex-start' : 'center',
    gap: rt.fontScale >= theme.stackFontScale ? theme.space.xs : theme.space.md,
  },
  text: { flexShrink: 1, flexGrow: 1, gap: 2 },
}));
