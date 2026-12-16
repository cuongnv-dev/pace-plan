import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  header: { padding: theme.space.md, gap: theme.space.xs },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm, paddingTop: theme.space.xs },
  tag: {
    paddingHorizontal: theme.space.sm,
    paddingVertical: theme.space.xs,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.color.surfaceRaised,
  },
  partTitle: { paddingHorizontal: theme.space.md, paddingTop: theme.space.md, paddingBottom: theme.space.xs, backgroundColor: theme.color.surfaceRaised },
  block: { paddingVertical: theme.space.sm },
  blockLabel: { paddingHorizontal: theme.space.md },
  // The rail beside the lines shows where the repeated block starts and ends.
  blockLines: { marginLeft: theme.space.md, borderLeftWidth: 2, borderLeftColor: theme.color.borderStrong },
  noBadge: { width: 32 }, // a ZoneBadge's width, so a walk lines up with the runs around it
}));
