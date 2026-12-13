import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme, rt) => ({
  screen: { flex: 1, backgroundColor: theme.color.bg },
  content: {
    paddingTop: rt.insets.top + theme.space.md,
    paddingHorizontal: theme.space.md,
    paddingBottom: theme.space.lg,
    gap: theme.space.lg,
  },
  result: { gap: theme.space.md },
  footer: {
    paddingHorizontal: theme.space.md,
    paddingTop: theme.space.sm,
    paddingBottom: theme.space.sm,
    gap: theme.space.sm,
    backgroundColor: theme.color.bg,
  },
}));
