import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ActionBar, AppText, Button, ScreenHeader, SessionCard, StatusView } from '@/components';

import { AdviceNote } from './components/AdviceNote/AdviceNote';
import { RunList } from './components/RunList/RunList';
import { styles } from './SessionScreen.styles';
import { useSessionScreen } from './useSessionScreen';

export default function SessionScreen() {
  const { t } = useTranslation();
  const { status, onRetry, card, runList, advice, adviceOpen, onToggleAdvice, scrollRef, onContentSizeChange, onEnterResult, onClose } = useSessionScreen();
  return (
    <View style={styles.screen}>
      {status ? (
        <StatusView status={status} onRetry={onRetry} />
      ) : (
        <ScrollView testID="session-scroll" ref={scrollRef} onContentSizeChange={onContentSizeChange} contentContainerStyle={styles.content}>
          <ScreenHeader title={t('session.screenTitle')} description={card ? undefined : t('session.none')} />
          {card ? (
            <>
              <SessionCard {...card} />
              <AppText variant="caption" tone="muted">
                {t('session.heatNote')}
              </AppText>
            </>
          ) : null}
          {runList ? <RunList {...runList} /> : null}
          {advice.length ? <AdviceNote items={advice} open={adviceOpen} onToggle={onToggleAdvice} /> : null}
        </ScrollView>
      )}
      <ActionBar>
        {onEnterResult ? <Button label={t('session.enterResult')} onPress={onEnterResult} /> : null}
        <Button label={t('session.close')} onPress={onClose} variant="secondary" />
      </ActionBar>
    </View>
  );
}
