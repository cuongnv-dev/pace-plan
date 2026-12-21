import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ActionBar, Button, ScreenHeader } from '@/components';

import { PlanOption } from './components/PlanOption/PlanOption';
import { styles } from './PlanChoiceScreen.styles';
import { usePlanChoiceScreen } from './usePlanChoiceScreen';

export default function PlanChoiceScreen() {
  const { t } = useTranslation();
  const { options, onContinue } = usePlanChoiceScreen();
  return (
    <View style={styles.screen}>
      {options.length ? (
        <>
          <ScrollView contentContainerStyle={styles.content}>
            <ScreenHeader title={t('planChoice.title')} />
            <View accessibilityRole="radiogroup" accessibilityLabel={t('planChoice.title')} style={styles.list}>
              {options.map((o) => (
                <PlanOption
                  key={o.id}
                  name={o.name}
                  description={o.description}
                  size={o.size}
                  checked={o.checked}
                  onPress={o.onSelect}
                  tag={o.suggested ? t('planChoice.tag') : undefined}
                  reasons={o.reasons}
                  notMain={o.notMain}
                  warning={o.warning}
                />
              ))}
            </View>
          </ScrollView>
          <ActionBar>
            <Button label={t('createPlan.next')} onPress={onContinue} />
          </ActionBar>
        </>
      ) : null}
    </View>
  );
}
