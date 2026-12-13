import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  container: { gap: theme.space.sm },
  input: {
    ...theme.font.number, // values typed here are times and distances
    minHeight: theme.size.control,
    paddingHorizontal: theme.space.md,
    borderRadius: theme.radius.md,
    borderWidth: 2, // same width in every state: only the color changes, no 1pt jump
    color: theme.color.text,
    backgroundColor: theme.color.surface,
    borderColor: theme.color.borderStrong,
    variants: {
      focused: { true: { borderColor: theme.color.accent } },
      invalid: { true: { borderColor: theme.color.danger } },
    },
  },
}));
