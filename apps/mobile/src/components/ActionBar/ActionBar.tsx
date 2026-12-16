import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { styles } from './ActionBar.styles';

/**
 * The screen's action buttons, pinned below the scroll view inside its KeyboardAvoidingView (UI-RULES "Action buttons").
 * SafeAreaView reads the screen's native safe area, which includes the floating tab bar. The open keyboard covers that
 * area, so the bar drops the inset then and sits right above the keys.
 */
export function ActionBar({ children }: { children: ReactNode }) {
  const [keyboardOpen, setKeyboardOpen] = useState(() => Keyboard.isVisible()); // UI-only state
  useEffect(() => {
    const show = Keyboard.addListener('keyboardWillShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardWillHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return (
    <SafeAreaView edges={keyboardOpen ? [] : ['bottom']}>
      <View style={styles.bar}>{children}</View>
    </SafeAreaView>
  );
}
