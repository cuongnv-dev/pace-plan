import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components';

import { styles } from './PaceScreen.styles';
import { usePaceScreen } from './usePaceScreen';

export default function PaceScreen() {
  const { t } = useTranslation();
  const { resultRange } = usePaceScreen();
  return (
    <View style={styles.container}>
      <AppText variant="title" accessibilityRole="header">
        {t('pace.title')}
      </AppText>
      <AppText>{resultRange}</AppText>
    </View>
  );
}
