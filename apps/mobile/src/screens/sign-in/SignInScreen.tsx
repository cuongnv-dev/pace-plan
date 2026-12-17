import { Trans, useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, ScreenHeader } from '@/components';

import { GoogleButton } from './components/GoogleButton';
import { styles } from './SignInScreen.styles';
import { useSignInScreen } from './useSignInScreen';

export default function SignInScreen() {
  const { t } = useTranslation();
  const { busy, error, onGoogle, onLater, onTerms, onPrivacy } = useSignInScreen();
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader title={t('signIn.title')} description={t('signIn.description')} />
        <AppText variant="caption" tone="muted">
          {t('signIn.method')}
        </AppText>
        {error ? <AppText tone="danger">{error}</AppText> : null}
      </ScrollView>
      {/* Pinned outside the scroll view (UI-RULES "Action buttons"). */}
      <SafeAreaView edges={['bottom']}>
        <View style={styles.footer}>
          <AppText tone="muted">
            <Trans
              i18nKey="signIn.agree"
              components={{
                terms: <AppText tone="link" accessibilityRole="link" onPress={onTerms} />,
                privacy: <AppText tone="link" accessibilityRole="link" onPress={onPrivacy} />,
              }}
            />
          </AppText>
          <GoogleButton label={t('signIn.google')} onPress={onGoogle} disabled={busy} />
          <Button label={t('signIn.later')} onPress={onLater} variant="secondary" />
        </View>
      </SafeAreaView>
    </View>
  );
}
