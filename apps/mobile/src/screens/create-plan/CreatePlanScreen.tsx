import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';

import { ActionBar, AppText, Button, ChipGroup, DateField, ScreenHeader, StatusView, TextField } from '@/components';

import { styles } from './CreatePlanScreen.styles';
import { useCreatePlanScreen } from './useCreatePlanScreen';

export default function CreatePlanScreen() {
  const { t } = useTranslation();
  const { status, onRetry, hasVdot, warning, notes, onClose, onToPace, form, canContinue, onContinue } = useCreatePlanScreen();
  const close = onClose ? <Button label={t('page.close')} onPress={onClose} variant="secondary" /> : null;
  if (status) {
    return (
      <View style={styles.screen}>
        <StatusView status={status} onRetry={onRetry} />
        {close ? <ActionBar>{close}</ActionBar> : null}
      </View>
    );
  }
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <ScreenHeader title={t('createPlan.title')} />
        {hasVdot ? (
          <>
            {/* First: a note below it may say where to enter a newer result. */}
            {warning ? <AppText tone="warning">{warning}</AppText> : null}
            {notes.map((note) => (
              <AppText key={note} tone="muted">
                {note}
              </AppText>
            ))}
            <ChipGroup label={t('createPlan.goal')} options={form.goalOptions} value={form.goal} onChange={form.onGoalChange} />
            <DateField
              label={t('createPlan.raceDate')}
              testID="race-date"
              value={form.raceDate}
              min={form.minDate}
              max={form.maxDate}
              onChange={form.onRaceDateChange}
              error={form.raceDateError}
            />
            <TextField
              label={t('createPlan.goalTime')}
              hint={t('form.durationHint')}
              error={form.goalTimeError}
              value={form.goalTime}
              onChangeText={form.onGoalTimeChange}
              keyboardType="number-pad"
            />
          </>
        ) : (
          <AppText tone="muted">{t('createPlan.noVdot')}</AppText>
        )}
      </ScrollView>
      <ActionBar>
        <Button label={hasVdot ? t('createPlan.next') : t('createPlan.toPace')} onPress={hasVdot ? onContinue : onToPace} disabled={hasVdot && !canContinue} />
        {close}
      </ActionBar>
    </KeyboardAvoidingView>
  );
}
