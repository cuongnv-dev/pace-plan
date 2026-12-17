import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';

import { ActionBar, AppText, Button, FieldError, ListRow, ResultForm, ScreenHeader, Section, StatValue, ZoneTable } from '@/components';
import { PAGES } from '@/content/pages';

import { styles } from './PaceScreen.styles';
import { usePaceScreen } from './usePaceScreen';

export default function PaceScreen() {
  const { t } = useTranslation();
  const { resultRange, form, canCalculate, onCalculate, onCreatePlan, onAbout, result } = usePaceScreen();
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
        <Section>
          <ListRow label={PAGES.about.title} onPress={onAbout} />
        </Section>
      </ScrollView>
      <ActionBar>
        {form.resultError ? <FieldError text={form.resultError} /> : null}
        <Button label={t('pace.calculate')} onPress={onCalculate} disabled={!canCalculate} />
        {result ? <Button label={t('pace.createPlan')} onPress={onCreatePlan} variant="secondary" /> : null}
      </ActionBar>
    </KeyboardAvoidingView>
  );
}
