import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme, rt) => {
  const stacked = rt.fontScale >= theme.stackFontScale || rt.screen.width < theme.narrowScreen; // large text or a narrow screen: the link goes under the row, as in ListRow
  return {
    run: { flexDirection: stacked ? 'column' : 'row', alignItems: stacked ? 'stretch' : 'center' },
    choice: stacked ? {} : { flex: 1 },
    details: { paddingLeft: stacked ? theme.space.md : 0, paddingRight: theme.space.md }, // beside the row, whose own padding is the gap
    error: { padding: theme.space.md },
  };
});
