import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  pressable: (pressed: boolean) => ({ opacity: pressed ? theme.opacity.pressed : 1 }),
  header: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md },
  headerText: { flex: 1, gap: theme.space.xs },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm, paddingTop: theme.space.xs },
  tag: {
    paddingHorizontal: theme.space.sm,
    paddingVertical: theme.space.xs,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.color.surfaceRaised,
  },
  partTitle: { paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, backgroundColor: theme.color.surfaceRaised },
  block: { paddingVertical: theme.space.sm },
  blockLabel: { paddingHorizontal: theme.space.md },
  // The rail beside the lines shows where the repeated block starts and ends.
  blockLines: { marginLeft: theme.space.md, borderLeftWidth: 2, borderLeftColor: theme.color.borderStrong },
  noBadge: { width: 32 }, // a ZoneBadge's width, so a walk lines up with the runs around it
}));
