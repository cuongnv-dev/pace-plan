import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  section: { gap: theme.space.sm },
  title: { paddingHorizontal: theme.space.md },
  card: {
    borderRadius: theme.radius.lg,
    backgroundColor: theme.color.surface,
    overflow: 'hidden',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: theme.space.md, // inset like iOS grouped lists
    backgroundColor: theme.color.separator,
  },
}));
