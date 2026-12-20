import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ActionBar, Button, ListRow, ScreenHeader, Section, StatusView } from '@/components';

import { styles } from './RunScreen.styles';
import { useRunScreen } from './useRunScreen';

export default function RunScreen() {
  const { t } = useTranslation();
  const { status, onRetry, description, rows, session, onClose } = useRunScreen();
  return (
    <View style={styles.screen}>
      {status ? (
        <StatusView status={status} onRetry={onRetry} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader title={t('runs.screenTitle')} description={description} />
          {rows.length ? (
            <Section>
              {rows.map(({ label, value, spoken }) => (
                <ListRow key={label} label={label} value={value} accessibilityLabel={spoken} />
              ))}
            </Section>
          ) : null}
          {session ? (
            <Section title={t('runs.session')}>
              <ListRow label={session.title} detail={session.detail} onPress={session.onPress} />
            </Section>
          ) : null}
        </ScrollView>
      )}
      <ActionBar>
        <Button label={t('runs.close')} onPress={onClose} variant="secondary" />
      </ActionBar>
    </View>
  );
}
