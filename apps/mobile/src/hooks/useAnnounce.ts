import { NavigationContext } from 'expo-router/react-navigation';
import { use, useEffect, useEffectEvent } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Tells VoiceOver a text when it appears or changes; null says nothing (iOS has no live regions). Silent on a screen that is not
 * in front: the tabs stay mounted and would all say the same.
 */
export function useAnnounce(text: string | null) {
  const navigation = use(NavigationContext); // not useNavigation: it throws outside a navigator, as in the tests
  const announce = useEffectEvent((said: string) => {
    if (navigation?.isFocused() ?? true) AccessibilityInfo.announceForAccessibility(said);
  });
  useEffect(() => {
    if (text) announce(text);
  }, [text]);
}
