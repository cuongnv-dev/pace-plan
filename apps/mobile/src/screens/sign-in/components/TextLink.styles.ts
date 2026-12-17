import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  link: (pressed: boolean) => ({
    minHeight: theme.size.touch,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    opacity: pressed ? theme.opacity.pressed : 1,
  }),
}));
