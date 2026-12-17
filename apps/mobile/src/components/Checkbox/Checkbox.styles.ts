import { StyleSheet } from 'react-native-unistyles';

const BOX = 24;

export const styles = StyleSheet.create((theme) => ({
  row: (pressed: boolean) => ({
    minHeight: theme.size.control,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.space.md,
    opacity: pressed ? theme.opacity.pressed : 1,
  }),
  box: (checked: boolean) => ({
    width: BOX,
    height: BOX,
    borderRadius: theme.space.xs,
    borderWidth: 2,
    borderColor: checked ? theme.color.accent : theme.color.borderStrong,
    backgroundColor: checked ? theme.color.accent : 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  }),
  label: { flex: 1 },
}));
