import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';

import { ActionBar, AppText, Button, Checkbox, FieldError, ResultForm, ScreenHeader, StatusView, ZoneTable } from '@/components';

import { styles } from './NewResultScreen.styles';
import { useNewResultScreen } from './useNewResultScreen';

export default function NewResultScreen() {
  const { t } = useTranslation();
  const {
    status, onRetry, nothingToUpdate, editing, form, badConditions, onToggleBadConditions, canCalculate, onCalculate,
    proposal, scrollRef, onProposalLayout, saving, error, onUpdate, onClose,
  } = useNewResultScreen();
  if (status) {
    return (
      <View style={styles.screen}>
        <StatusView status={status} onRetry={onRetry} />
      </View>
    );
  }
  if (nothingToUpdate) return <View style={styles.screen} />; // on its way to the Pace tab
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      {/* Leaving mid-save would hide whether the VDOT changed. */}
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <ScreenHeader title={t(editing ? 'newResult.editTitle' : 'newResult.title')} />
        <View style={styles.form} pointerEvents={saving ? 'none' : 'auto'}>
          <ResultForm form={form} />
          <Checkbox label={t('newResult.badConditions')} checked={badConditions} onPress={onToggleBadConditions} />
        </View>
        {proposal ? (
          <View style={styles.proposal} onLayout={onProposalLayout}>
            <AppText variant="headline" accessibilityRole="header">
              {proposal.title}
            </AppText>
            {proposal.notes.map((note) => (
              <AppText key={note}>{note}</AppText>
            ))}
            {proposal.warning ? <AppText tone="warning">{proposal.warning}</AppText> : null}
            <ZoneTable paces={proposal.paces} />
          </View>
        ) : null}
      </ScrollView>
      <ActionBar>
        {error ? <FieldError text={error} /> : null}
        {proposal ? (
          <>
            {proposal.canApply ? <Button label={t(editing ? 'newResult.saveEdit' : 'newResult.update')} onPress={onUpdate} disabled={saving} /> : null}
            {editing ? null : (
              <Button label={t(proposal.canApply ? 'newResult.keepOld' : 'newResult.close')} onPress={onClose} variant="secondary" disabled={saving} />
            )}
          </>
        ) : (
          <>
            {form.resultError ? <FieldError text={form.resultError} /> : null}
            <Button label={t('newResult.calculate')} onPress={onCalculate} disabled={!canCalculate} />
          </>
        )}
        {editing ? <Button label={t('newResult.cancel')} onPress={onClose} variant="secondary" disabled={saving} /> : null}
      </ActionBar>
    </KeyboardAvoidingView>
  );
}
