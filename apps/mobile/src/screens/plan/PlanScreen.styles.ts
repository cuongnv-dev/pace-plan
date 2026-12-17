import { StyleSheet } from 'react-native-unistyles';

// The list scrolls to the current week while its tab is still hidden, before iOS reports the tab bar (49 + 34 pt).
const TAB_BAR = 83;

export const styles = StyleSheet.create((theme) => ({
  screen: { flex: 1, backgroundColor: theme.color.bg },
  content: (top: number, bottom: number) => ({
    paddingTop: top + theme.space.md,
    paddingHorizontal: theme.space.md,
    paddingBottom: Math.max(bottom, TAB_BAR) + theme.space.lg,
    gap: theme.space.md,
  }),
  summary: { gap: theme.space.xs, paddingBottom: theme.space.sm },
}));
