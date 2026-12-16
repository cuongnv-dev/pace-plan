import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';

import { ActionBar, AppText, Button, ChipGroup, FieldError, ScreenHeader, StatusView, TextField } from '@/components';

import { styles } from './RunnerProfileScreen.styles';
import { useRunnerProfileScreen } from './useRunnerProfileScreen';

export default function RunnerProfileScreen() {
  const { t } = useTranslation();
  const { status, onRetry, form, blockTexts, canContinue, onContinue } = useRunnerProfileScreen();
  if (status) {
    return (
      <View style={styles.screen}>
        <StatusView status={status} onRetry={onRetry} />
      </View>
    );
  }
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <ScreenHeader title={t('profile.title')} />
        <TextField label={t('profile.km')} error={form.kmError} value={form.km} onChangeText={form.onKmChange} keyboardType="decimal-pad" />
        <View style={styles.group}>
          <ChipGroup label={t('profile.longest')} options={form.unitOptions} value={form.longestUnit} onChange={form.onUnitChange} />
          <TextField
            label={form.longestLabel}
            hint={form.longestHint}
            error={form.longestError}
            value={form.longest}
            onChangeText={form.onLongestChange}
            keyboardType="decimal-pad"
          />
        </View>
        <ChipGroup label={t('profile.runs')} options={form.runsOptions} value={form.runsPerWeek} onChange={form.onRunsChange} />
        <ChipGroup label={t('profile.longRunDay')} options={form.dayOptions} value={form.longRunDay} onChange={form.onDayChange} />
        {form.showFast ? (
          <ChipGroup label={t('profile.fastWorkouts')} options={form.yesNo} value={form.fastWorkouts} onChange={form.onFastChange} />
        ) : null}
        <ChipGroup
          label={t('profile.consistent')}
          options={form.consistentOptions}
          value={form.consistentWeeks}
          onChange={form.onConsistentChange}
        />
        <ChipGroup label={t('profile.canRun5k')} options={form.yesNo} value={form.canRun5k} onChange={form.onCanRun5kChange} error={form.canRun5kError} />
        <AppText variant="headline">{t('profile.optional')}</AppText>
        <TextField label={t('profile.name')} value={form.name} onChangeText={form.onNameChange} />
        <TextField label={t('profile.birthYear')} error={form.birthYearError} value={form.birthYear} onChangeText={form.onBirthYearChange} keyboardType="number-pad" />
        <ChipGroup label={t('profile.sex')} options={form.sexOptions} value={form.sex} onChange={form.onSexChange} />
        <TextField label={t('profile.weight')} error={form.weightError} value={form.weightKg} onChangeText={form.onWeightChange} keyboardType="decimal-pad" />
        <TextField label={t('profile.height')} error={form.heightError} value={form.heightCm} onChangeText={form.onHeightChange} keyboardType="number-pad" />
      </ScrollView>
      <ActionBar>
        {blockTexts.map((text) => (
          <FieldError key={text} text={text} />
        ))}
        <Button label={t('createPlan.next')} onPress={onContinue} disabled={!canContinue} />
      </ActionBar>
    </KeyboardAvoidingView>
  );
}
