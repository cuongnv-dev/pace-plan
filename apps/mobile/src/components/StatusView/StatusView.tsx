import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '../AppText/AppText';
import { Button } from '../Button/Button';
import { styles } from './StatusView.styles';

export type StatusViewProps = { status: 'loading' | 'error'; onRetry: () => void };

/** What a screen shows while its data loads, or when loading failed (with a retry). */
export function StatusView({ status, onRetry }: StatusViewProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <AppText>{t(status === 'loading' ? 'status.loading' : 'status.error')}</AppText>
      {status === 'error' ? <Button label={t('status.retry')} onPress={onRetry} /> : null}
    </View>
  );
}
