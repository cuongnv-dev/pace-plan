import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  container: { gap: theme.space.sm },
  group: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.space.sm,
  },
  // Selected: lime fill + black text, so the choice is not shown by weight alone.
  chip: (selected: boolean, pressed: boolean) => ({
    minHeight: 44, // iOS touch target
    minWidth: 64,
    paddingHorizontal: theme.space.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.pill,
    backgroundColor: selected ? theme.color.accent : theme.color.surfaceRaised,
    opacity: pressed && !selected ? theme.opacity.chipPressed : 1,
  }),
}));
