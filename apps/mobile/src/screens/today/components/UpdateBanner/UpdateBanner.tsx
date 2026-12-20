import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText, Button } from '@/components';

import { styles } from './UpdateBanner.styles';

/** A new version is downloaded; the button restarts the app into it. */
export function UpdateBanner({ onUpdate }: { onUpdate: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.banner}>
      <View style={styles.text}>
        <AppText>{t('today.update')}</AppText>
      </View>
      <Button label={t('today.updateNow')} variant="secondary" onPress={onUpdate} />
    </View>
  );
}
