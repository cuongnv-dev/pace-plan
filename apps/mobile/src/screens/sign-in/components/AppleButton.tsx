import { AppleAuthenticationButton, AppleAuthenticationButtonStyle, AppleAuthenticationButtonType } from 'expo-apple-authentication';
import { View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { styles } from './AppleButton.styles';

type AppleButtonProps = { onPress: () => void; disabled?: boolean };

/** The system "Continue with Apple" button (Apple's rules: its own label, logo and colors; white on our black screen). */
export function AppleButton({ onPress, disabled = false }: AppleButtonProps) {
  const { theme } = useUnistyles();
  return (
    <View style={styles.wrapper(disabled)} pointerEvents={disabled ? 'none' : 'auto'}>
      <AppleAuthenticationButton
        buttonType={AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={AppleAuthenticationButtonStyle.WHITE}
        cornerRadius={theme.size.control / 2}
        // VoiceOver activates the button without a touch, so pointerEvents alone would not stop it.
        onPress={disabled ? () => {} : onPress}
        // The native view takes the usual view props: VoiceOver then says the button is dimmed.
        accessibilityState={{ disabled }}
        style={styles.button}
      />
    </View>
  );
}
