import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingVertical: theme.space.sm,
    paddingLeft: theme.space.md,
    paddingRight: theme.space.sm,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.color.surface,
  },
  text: { flex: 1 },
}));
