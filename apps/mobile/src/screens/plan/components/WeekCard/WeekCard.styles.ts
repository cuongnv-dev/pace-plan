import { StyleSheet } from 'react-native-unistyles';

const OUTLINE = 2;

export const styles = StyleSheet.create((theme) => ({
  // The border is always there, so a new current week moves nothing.
  outline: (current: boolean) => ({
    borderWidth: OUTLINE,
    borderRadius: theme.radius.lg + OUTLINE,
    borderColor: current ? theme.color.accent : 'transparent',
  }),
  header: { padding: theme.space.md, gap: theme.space.xs },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.sm },
  tag: {
    paddingHorizontal: theme.space.sm,
    paddingVertical: theme.space.xs,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.color.surfaceRaised,
  },
}));
