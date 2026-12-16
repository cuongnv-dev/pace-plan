import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ActionBar, Button, ScreenHeader, SessionCard, StatusView } from '@/components';

import { styles } from './SessionScreen.styles';
import { useSessionScreen } from './useSessionScreen';

export default function SessionScreen() {
  const { t } = useTranslation();
  const { status, onRetry, card, onClose } = useSessionScreen();
  return (
    <View style={styles.screen}>
      {status ? (
        <StatusView status={status} onRetry={onRetry} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader title={t('session.screenTitle')} description={card ? undefined : t('session.none')} />
          {card ? <SessionCard {...card} /> : null}
        </ScrollView>
      )}
      <ActionBar>
        <Button label={t('session.close')} onPress={onClose} variant="secondary" />
      </ActionBar>
    </View>
  );
}
