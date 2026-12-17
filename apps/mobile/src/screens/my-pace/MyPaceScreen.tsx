import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ActionBar, AppText, Button, ListRow, ScreenHeader, Section, StatusView, StatValue, ZoneTable } from '@/components';
import PaceScreen from '@/screens/pace/PaceScreen';

import { styles } from './MyPaceScreen.styles';
import { useMyPaceScreen } from './useMyPaceScreen';

export default function MyPaceScreen() {
  const { t } = useTranslation();
  const { listKey, status, onRetry, current, history, onNewResult, onEdit } = useMyPaceScreen();
  if (status) {
    return (
      <View style={styles.screen}>
        <StatusView status={status} onRetry={onRetry} />
      </View>
    );
  }
  if (!current) return <PaceScreen />;
  return (
    <View style={styles.screen}>
      <ScrollView key={listKey} contentContainerStyle={styles.content}>
        <ScreenHeader title={t('pace.title')} />
        <StatValue value={current.vdot} unit={t('pace.vdot')} label={current.appliedFrom} accessibilityLabel={current.accessibilityLabel} />
        <ZoneTable paces={current.paces} />
        <Section title={t('pace.historyTitle')}>
          {history.map((row) => (
            <Fragment key={row.id}>
              <ListRow label={row.date} detail={row.result} value={row.vdot} accessibilityLabel={row.accessibilityLabel} />
              {row.canEdit ? <ListRow label={t('pace.edit')} accessibilityLabel={t('newResult.editTitle')} onPress={onEdit} /> : null}
            </Fragment>
          ))}
        </Section>
        <AppText variant="caption" tone="muted">
          {t('pace.estimateNote')}
        </AppText>
      </ScrollView>
      <ActionBar>
        <Button label={t('pace.newResult')} onPress={onNewResult} />
      </ActionBar>
    </View>
  );
}
