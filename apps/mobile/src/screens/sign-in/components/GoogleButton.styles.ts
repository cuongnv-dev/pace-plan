import { StyleSheet } from 'react-native-unistyles';

// Google branding guidelines, iOS: 16 before the G, 12 after it, 16 after the text; 1px stroke inside.
export const styles = StyleSheet.create((theme) => ({
  button: (pressed: boolean, disabled: boolean) => ({
    minHeight: theme.size.control,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.google.stroke,
    backgroundColor: theme.google.fill,
    opacity: disabled ? theme.opacity.disabled : pressed ? theme.opacity.pressed : 1,
  }),
  logo: { width: 20, height: 20, marginRight: 12 },
}));
