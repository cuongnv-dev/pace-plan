import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme, rt) => ({
  container: {
    flex: 1,
    backgroundColor: theme.color.bg,
    paddingTop: rt.insets.top + theme.space.md,
    paddingHorizontal: theme.space.md,
    gap: theme.space.sm,
  },
  title: {
    ...theme.font.title,
    color: theme.color.text,
  },
  body: {
    ...theme.font.body,
    color: theme.color.text,
  },
}));
