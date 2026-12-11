import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { styles } from './PaceScreen.styles';
import { usePaceScreen } from './usePaceScreen';

export default function PaceScreen() {
  const { t } = useTranslation();
  const { resultRange } = usePaceScreen();
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('pace.title')}
      </Text>
      <Text style={styles.body}>{resultRange}</Text>
    </View>
  );
}
