import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  badge: {
    alignSelf: 'flex-start', // size to the letter, never stretch in a column
    minWidth: 32, // grows with Dynamic Type instead of clipping the letter
    minHeight: 32,
    paddingHorizontal: theme.space.xs,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    variants: {
      zone: {
        E: { backgroundColor: theme.zone.E.bg },
        M: { backgroundColor: theme.zone.M.bg },
        T: { backgroundColor: theme.zone.T.bg },
        I: { backgroundColor: theme.zone.I.bg },
        R: { backgroundColor: theme.zone.R.bg },
        race: { backgroundColor: theme.color.text },
      },
    },
  },
  letter: {
    ...theme.font.headline,
    variants: {
      zone: {
        E: { color: theme.zone.E.fg },
        M: { color: theme.zone.M.fg },
        T: { color: theme.zone.T.fg },
        I: { color: theme.zone.I.fg },
        R: { color: theme.zone.R.fg },
        race: {},
      },
    },
  },
}));
