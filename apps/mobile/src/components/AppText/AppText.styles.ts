import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  text: {
    variants: {
      variant: {
        title: theme.font.title,
        headline: theme.font.headline,
        body: theme.font.body,
        caption: theme.font.caption,
        number: theme.font.number,
        display: theme.font.display,
        unit: theme.font.unit,
        default: theme.font.body,
      },
      tone: {
        muted: { color: theme.color.textMuted },
        accent: { color: theme.color.accent },
        danger: { color: theme.color.danger },
        warning: { color: theme.color.warning },
        link: { color: theme.color.text, textDecorationLine: 'underline' }, // inside a muted sentence
        onAccent: { color: theme.color.onAccent },
        onGoogle: { color: theme.google.text }, // only on Google's sign-in button
        default: { color: theme.color.text },
      },
    },
  },
}));
