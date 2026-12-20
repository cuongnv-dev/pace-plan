import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  screen: { flex: 1, backgroundColor: theme.color.bg },
  // No top inset here: the scroll view adds the safe area itself, tab bar included.
  content: { paddingTop: theme.space.md, paddingHorizontal: theme.space.md, paddingBottom: theme.space.lg, gap: theme.space.lg },
  session: { gap: theme.space.sm },
  sessionTitle: { paddingHorizontal: theme.space.md },
}));
