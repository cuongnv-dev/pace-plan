import { ActivityIndicator, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { AppText } from '../AppText/AppText';
import { styles } from './Loading.styles';

/** A spinner with what is being waited for. */
export function Loading({ label }: { label: string }) {
  const { theme } = useUnistyles(); // the spinner takes a color prop, not a style
  return (
    <View style={styles.row}>
      <ActivityIndicator color={theme.color.text} />
      <AppText>{label}</AppText>
    </View>
  );
}
