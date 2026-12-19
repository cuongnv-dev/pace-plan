import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  button: (pressed: boolean) => ({
    minHeight: theme.size.control,
    paddingHorizontal: theme.space.lg,
    borderRadius: theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: pressed ? theme.opacity.pressed : 1,
    variants: {
      variant: {
        primary: { backgroundColor: theme.color.accent },
        secondary: { backgroundColor: theme.color.surfaceRaised },
        danger: { backgroundColor: theme.color.surfaceRaised },
        default: { backgroundColor: theme.color.accent },
      },
      disabled: {
        true: { opacity: theme.opacity.disabled },
      },
    },
  }),
  spinner: { position: 'absolute', left: theme.space.lg }, // out of the flow: the label does not move
}));
