import { StyleSheet } from 'react-native-unistyles';

// Google branding guidelines, iOS: 16 before the G, 12 after it, 16 after the text; 1px stroke inside.
export const styles = StyleSheet.create((theme) => ({
  button: (pressed: boolean, disabled: boolean) => ({
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.google.stroke,
    backgroundColor: theme.google.fill,
    opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
  }),
  logo: { width: 20, height: 20, marginRight: 12 },
}));
