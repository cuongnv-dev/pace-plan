import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ScreenHeader } from '@/components';

import { styles } from './PlanScreen.styles';

// Placeholder until Plan 3a builds this screen.
export default function PlanScreen() {
  const { t } = useTranslation();
  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('plan.title')} />
    </View>
  );
}
