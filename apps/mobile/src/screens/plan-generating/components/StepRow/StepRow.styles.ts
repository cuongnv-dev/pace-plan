import { StyleSheet } from 'react-native-unistyles';

const MARK = 24;

export const styles = StyleSheet.create((theme) => ({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  mark: { width: MARK, height: MARK, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
}));
