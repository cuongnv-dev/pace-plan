import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  toggle: (pressed: boolean) => ({
    minHeight: theme.size.control,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.sm,
    opacity: pressed ? theme.opacity.pressed : 1,
  }),
  title: { flex: 1 },
  item: { padding: theme.space.md, gap: theme.space.xs },
}));
