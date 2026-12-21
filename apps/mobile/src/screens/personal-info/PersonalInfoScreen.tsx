import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, View } from 'react-native';

import { ActionBar, Button, FieldError, FormScrollView, PersonalFields, ScreenHeader } from '@/components';

import { styles } from './PersonalInfoScreen.styles';
import { usePersonalInfoScreen } from './usePersonalInfoScreen';

export default function PersonalInfoScreen() {
  const { t } = useTranslation();
  const { hasData, form, canSave, saving, error, onSave } = usePersonalInfoScreen();
  if (!hasData) return <View style={styles.screen} />; // on its way to Profile
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      {/* Leaving mid-save would hide whether it worked. */}
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <FormScrollView contentContainerStyle={styles.content}>
        <ScreenHeader title={t('personalInfo.title')} />
        <View style={styles.form} pointerEvents={saving ? 'none' : 'auto'}>
          <PersonalFields form={form} />
        </View>
      </FormScrollView>
      <ActionBar>
        {error ? <FieldError text={error} /> : null}
        <Button label={t('personalInfo.save')} onPress={onSave} disabled={!canSave} loading={saving} />
      </ActionBar>
    </KeyboardAvoidingView>
  );
}
