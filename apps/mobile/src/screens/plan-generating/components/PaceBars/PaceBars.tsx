import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';

import { GENERATING_STEP_MS } from '../../generating.logic';

import { styles } from './PaceBars.styles';

const WIDTHS = [160, 134, 109, 83, 57];

/** The lime part of a bar: grows from the left during its step, or is full at once with Reduce Motion. */
function Fill({ moves }: { moves: boolean }) {
  const [scaleX] = useState(() => new Animated.Value(moves ? 0 : 1));
  useEffect(() => {
    const grow = Animated.timing(scaleX, { toValue: 1, duration: GENERATING_STEP_MS, useNativeDriver: true });
    grow.start();
    return () => grow.stop();
  }, [scaleX]);
  const grown = { transform: [{ scaleX }] }; // an animated value, so not in the styles file
  return <Animated.View testID="pace-bar-fill" style={[styles.fill, grown]} />;
}

/** The app's logo filling up, one bar per generating step; with Reduce Motion a bar is lit when its step is done. Decoration: the steps say it in words. */
export function PaceBars({ done, moves }: { done: number; moves: boolean }) {
  return (
    <View accessibilityElementsHidden style={styles.logo}>
      {WIDTHS.map((width, i) => (
        <View key={width} style={styles.bar(width)}>
          {i < done || (i === done && moves) ? <Fill moves={moves} /> : null}
        </View>
      ))}
    </View>
  );
}
