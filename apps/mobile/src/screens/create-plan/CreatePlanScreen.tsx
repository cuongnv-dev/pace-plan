import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ScreenHeader } from '@/components';

import { styles } from './CreatePlanScreen.styles';

// Placeholder until Plan 3a builds this screen.
export default function CreatePlanScreen() {
  const { t } = useTranslation();
  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('createPlan.title')} />
    </View>
  );
}
