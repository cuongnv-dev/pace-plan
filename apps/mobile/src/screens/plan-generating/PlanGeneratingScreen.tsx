import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ScreenHeader } from '@/components';

import { StepRow } from './components/StepRow/StepRow';
import { styles } from './PlanGeneratingScreen.styles';
import { usePlanGeneratingScreen } from './usePlanGeneratingScreen';

export default function PlanGeneratingScreen() {
  const { t } = useTranslation();
  const { steps, spins } = usePlanGeneratingScreen();
  return (
    <View style={styles.screen}>
      {steps.length ? (
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader title={t('generating.title')} />
          <View style={styles.steps}>
            {steps.map((s) => (
              <StepRow key={s.key} text={s.text} done={s.done} spins={spins} />
            ))}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}
