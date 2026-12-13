import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, ResultForm, ScreenHeader, StatValue, ZoneTable } from '@/components';

import { styles } from './PaceScreen.styles';
import { usePaceScreen } from './usePaceScreen';

export default function PaceScreen() {
  const { t } = useTranslation();
  const { resultRange, form, onCalculate, onCreatePlan, result } = usePaceScreen();
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <ScreenHeader title={t('pace.title')} description={resultRange} />
        <ResultForm form={form} />
        {result ? (
          <View style={styles.result}>
            <StatValue value={result.vdot} label={t('pace.vdotLabel')} />
            {result.warning ? <AppText tone="warning">{result.warning}</AppText> : null}
            <ZoneTable paces={result.paces} />
            <AppText variant="caption" tone="muted">
              {t('pace.estimateNote')}
            </AppText>
          </View>
        ) : null}
      </ScrollView>
      {/* Pinned outside the scroll view (UI-RULES "Action buttons"); the keyboard pushes it up.
          SafeAreaView reads this screen's native safe area, which includes the floating tab bar. */}
      <SafeAreaView edges={['bottom']}>
        <View style={styles.footer}>
          <Button label={t('pace.calculate')} onPress={onCalculate} />
          {result ? <Button label={t('pace.createPlan')} onPress={onCreatePlan} variant="secondary" /> : null}
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
