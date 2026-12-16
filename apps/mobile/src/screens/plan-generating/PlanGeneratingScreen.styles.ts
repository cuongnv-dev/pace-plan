import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme, rt) => ({
  screen: { flex: 1, backgroundColor: theme.color.bg },
  content: {
    paddingTop: rt.insets.top + theme.space.md,
    paddingHorizontal: theme.space.md,
    paddingBottom: rt.insets.bottom + theme.space.lg,
    gap: theme.space.lg,
  },
  steps: { gap: theme.space.md },
}));
