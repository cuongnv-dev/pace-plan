import { useWindowDimensions } from 'react-native';

/**
 * Key for the scroll view of a screen that stays mounted (the tabs, the signed-out calculator): a new text size builds a new list.
 * Without it React Native 0.88 measures part of the text at the old size once the list scrolls, and its end stays out of reach.
 */
export function useListKey() {
  return useWindowDimensions().fontScale;
}
