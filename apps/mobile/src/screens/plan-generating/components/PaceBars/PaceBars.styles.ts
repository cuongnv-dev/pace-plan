import { StyleSheet } from 'react-native-unistyles';

// The logo (assets/expo.icon/Assets/pace-bars.svg) at 2/7: five left-aligned bars, leaning as one block.
const HEIGHT = 24;
const GAP = 10;

export const styles = StyleSheet.create((theme) => ({
  logo: { alignSelf: 'center', gap: GAP, paddingVertical: theme.space.xl, transform: [{ skewX: '-10.9deg' }] },
  bar: (width: number) => ({ width, height: HEIGHT, backgroundColor: theme.color.surfaceRaised }),
  fill: { flex: 1, backgroundColor: theme.color.accent, transformOrigin: 'left' },
}));
