import { View } from 'react-native';

import { AppText } from '../AppText/AppText';
import { styles } from './ScreenHeader.styles';

export type ScreenHeaderProps = { title: string; description?: string };

/** Large left-aligned title with an optional muted description (top of each screen). */
export function ScreenHeader({ title, description }: ScreenHeaderProps) {
  return (
    <View style={styles.header}>
      <AppText variant="title" accessibilityRole="header">
        {title}
      </AppText>
      {description ? <AppText tone="muted">{description}</AppText> : null}
    </View>
  );
}
