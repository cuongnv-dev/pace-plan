import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { AppText } from '@/components';

import { styles } from './StepRow.styles';

/** One generating step: a spinner while it runs (still with Reduce Motion), a check when done. */
export function StepRow({ text, done, spins }: { text: string; done: boolean; spins: boolean }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles(); // both marks take a color prop, not a style
  return (
    <View accessible accessibilityLabel={text} accessibilityValue={{ text: t(done ? 'generating.stepDone' : 'generating.stepCurrent') }} style={styles.row}>
      <View style={styles.mark}>
        {done ? (
          <SymbolView name="checkmark" size={20} tintColor={theme.color.text} />
        ) : (
          <ActivityIndicator testID="step-spinner" color={theme.color.text} animating={spins} hidesWhenStopped={false} />
        )}
      </View>
      <View style={styles.text}>
        <AppText tone={done ? 'muted' : undefined}>{text}</AppText>
      </View>
    </View>
  );
}
