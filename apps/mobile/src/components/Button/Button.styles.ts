import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  button: (pressed: boolean) => ({
    minHeight: 52, // full-width action, above the 44pt touch target
    paddingHorizontal: theme.space.lg,
    borderRadius: theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: pressed ? 0.7 : 1,
    variants: {
      variant: {
        primary: { backgroundColor: theme.color.accent },
        secondary: { backgroundColor: theme.color.surfaceRaised },
        default: { backgroundColor: theme.color.accent },
      },
      disabled: {
        true: { opacity: 0.4 },
      },
    },
  }),
}));
