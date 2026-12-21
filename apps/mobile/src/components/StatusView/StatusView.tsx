import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAnnounce } from '@/hooks/useAnnounce';

import { AppText } from '../AppText/AppText';
import { Button } from '../Button/Button';
import { Loading } from '../Loading/Loading';
import { styles } from './StatusView.styles';

export type StatusViewProps = { status: 'loading' | 'error'; onRetry: () => void };

/** What a screen shows while its data loads, or when loading failed (with a retry). */
export function StatusView({ status, onRetry }: StatusViewProps) {
  const { t } = useTranslation();
  useAnnounce(status === 'error' ? t('status.error') : null);
  return (
    <View style={styles.container}>
      {status === 'loading' ? (
        <Loading label={t('status.loading')} />
      ) : (
        <>
          <AppText>{t('status.error')}</AppText>
          <Button label={t('status.retry')} onPress={onRetry} />
        </>
      )}
    </View>
  );
}
