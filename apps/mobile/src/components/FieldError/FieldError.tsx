import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

import { AppText } from '../AppText/AppText';

/** Error line under a chip group or date row: danger text, announced to VoiceOver when it appears (iOS has no live regions). */
export function FieldError({ text }: { text: string }) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return (
    <AppText variant="caption" tone="danger">
      {text}
    </AppText>
  );
}
