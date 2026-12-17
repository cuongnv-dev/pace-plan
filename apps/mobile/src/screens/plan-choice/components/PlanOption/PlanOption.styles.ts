import { StyleSheet } from 'react-native-unistyles';

const MARK = 24;
const DOT = 12;

export const styles = StyleSheet.create((theme) => ({
  // The 2pt border is always there, so selecting a plan moves nothing.
  card: (checked: boolean, pressed: boolean) => ({
    padding: theme.space.md,
    gap: theme.space.sm,
    borderRadius: theme.radius.lg,
    borderWidth: 2,
    borderColor: checked ? theme.color.accent : 'transparent',
    backgroundColor: theme.color.surface,
    opacity: pressed ? theme.opacity.pressed : 1,
  }),
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  name: { flex: 1 },
  mark: (checked: boolean) => ({
    width: MARK,
    height: MARK,
    borderRadius: MARK / 2,
    borderWidth: 2,
    borderColor: checked ? theme.color.accent : theme.color.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  }),
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: theme.color.accent },
  tag: {
    alignSelf: 'flex-start',
    paddingHorizontal: theme.space.sm,
    paddingVertical: theme.space.xs,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.color.surfaceRaised,
  },
}));
