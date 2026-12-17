import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme, rt) => ({
  screen: { flex: 1, backgroundColor: theme.color.bg },
  content: {
    paddingTop: rt.insets.top + theme.space.md,
    paddingHorizontal: theme.space.md,
    paddingBottom: theme.space.lg,
    gap: theme.space.lg,
  },
  form: { gap: theme.space.lg },
  proposal: { gap: theme.space.md },
}));
