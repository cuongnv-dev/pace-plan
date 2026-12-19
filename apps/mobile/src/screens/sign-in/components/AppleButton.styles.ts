import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  // The native button has no disabled prop: while a sign-in runs, a dimmed wrapper takes the touches.
  wrapper: (disabled: boolean) => ({ opacity: disabled ? theme.opacity.disabled : 1 }),
  button: { height: theme.size.control },
}));
