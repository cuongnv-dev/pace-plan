import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ActionBar, Button, FieldError, ScreenHeader } from '@/components';

import { styles } from './DeleteAccountScreen.styles';
import { useDeleteAccountScreen } from './useDeleteAccountScreen';

export default function DeleteAccountScreen() {
  const { t } = useTranslation();
  const { deleting, error, onDelete, onKeep } = useDeleteAccountScreen();
  return (
    <View style={styles.screen}>
      {/* Leaving mid-delete would hide whether it worked. */}
      <Stack.Screen options={{ gestureEnabled: !deleting }} />
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader title={t('deleteAccount.title')} description={t('deleteAccount.note')} />
      </ScrollView>
      <ActionBar>
        {error ? <FieldError text={error} /> : null}
        <Button label={t('deleteAccount.confirm')} variant="danger" onPress={onDelete} disabled={deleting} />
        <Button label={t('deleteAccount.keep')} variant="secondary" onPress={onKeep} disabled={deleting} />
      </ActionBar>
    </View>
  );
}
