import { DarkTheme, type Theme } from 'expo-router';

import { dark } from './themes';

/** React Navigation theme from our tokens, so screen containers and tabs match the app. */
export const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: dark.color.bg,
    card: dark.color.surface,
    text: dark.color.text,
    border: dark.color.separator,
    primary: dark.color.accent,
  },
};
