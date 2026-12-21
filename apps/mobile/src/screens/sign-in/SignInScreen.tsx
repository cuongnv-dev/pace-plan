import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Loading, ScreenHeader } from '@/components';

import { AppleButton } from './components/AppleButton';
import { GoogleButton } from './components/GoogleButton';
import { TextLink } from './components/TextLink';
import { styles } from './SignInScreen.styles';
import { useSignInScreen } from './useSignInScreen';

export default function SignInScreen() {
  const { t } = useTranslation();
  const { busy, error, appleAvailable, onApple, onGoogle, onLater, legal } = useSignInScreen();
  return (
    <View style={styles.screen}>
      {/* Leaving now would open Today over whatever the runner went on to, once the answer is there. */}
      <Stack.Screen options={{ gestureEnabled: !busy }} />
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader title={t('signIn.title')} description={t('signIn.description')} />
        <AppText variant="caption" tone="muted">
          {t('signIn.method')}
        </AppText>
        {error ? <AppText tone="danger">{error}</AppText> : null}
        {busy ? <Loading label={t('signIn.busy')} /> : null}
      </ScrollView>
      {/* Pinned outside the scroll view (UI-RULES "Action buttons"). */}
      <SafeAreaView edges={['bottom']}>
        <View style={styles.footer}>
          <View>
            <AppText tone="muted">{t('signIn.agree')}</AppText>
            {legal.map((link) => (
              <TextLink key={link.label} {...link} />
            ))}
          </View>
          {appleAvailable ? <AppleButton onPress={onApple} disabled={busy} /> : null}
          <GoogleButton label={t('signIn.google')} onPress={onGoogle} disabled={busy} />
          <Button label={t('signIn.later')} onPress={onLater} variant="secondary" disabled={busy} />
        </View>
      </SafeAreaView>
    </View>
  );
}
