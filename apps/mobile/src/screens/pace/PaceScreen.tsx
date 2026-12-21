import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, View } from 'react-native';

import { ActionBar, AppText, Button, FieldError, FormScrollView, ListRow, ResultForm, ScreenHeader, Section, StatValue, ZoneTable } from '@/components';

import { styles } from './PaceScreen.styles';
import { usePaceScreen } from './usePaceScreen';

export default function PaceScreen() {
  const { t } = useTranslation();
  const { listKey, resultRange, form, canCalculate, onCalculate, onCreatePlan, signIn, about, result } = usePaceScreen();
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <FormScrollView key={listKey} contentContainerStyle={styles.content}>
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
          {signIn ? <ListRow {...signIn} /> : null}
          <ListRow {...about} />
        </Section>
      </FormScrollView>
      <ActionBar>
        {form.resultError ? <FieldError text={form.resultError} /> : null}
        <Button label={t('pace.calculate')} onPress={onCalculate} disabled={!canCalculate} />
        {result ? <Button label={t('pace.createPlan')} onPress={onCreatePlan} variant="secondary" /> : null}
      </ActionBar>
    </KeyboardAvoidingView>
  );
}
