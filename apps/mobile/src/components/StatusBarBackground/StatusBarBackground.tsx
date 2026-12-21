import { View } from 'react-native';

import { systemDrawsBars } from '@/theme/systemBars';

import { styles } from './StatusBarBackground.styles';

/** Over every screen, so no scrolled text shows under the clock (S4). */
export function StatusBarBackground() {
  if (systemDrawsBars()) return null;
  return <View testID="status-bar-background" pointerEvents="none" style={styles.background} />;
}
