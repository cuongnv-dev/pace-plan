import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ScreenHeader } from '@/components';

import { styles } from './TodayScreen.styles';

// Placeholder until Plan 3a builds this screen.
export default function TodayScreen() {
  const { t } = useTranslation();
  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('today.title')} />
    </View>
  );
}
