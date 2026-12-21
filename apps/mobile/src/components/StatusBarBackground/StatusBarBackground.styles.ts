import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme, rt) => ({
  background: { position: 'absolute', top: 0, left: 0, right: 0, height: rt.insets.top, backgroundColor: theme.color.bg },
}));
