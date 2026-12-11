import { StyleSheet } from 'react-native-unistyles';

import { dark, light } from './themes';

const themes = { light, dark };

type AppThemes = typeof themes;

declare module 'react-native-unistyles' {
  export interface UnistylesThemes extends AppThemes {}
}

// Must run before any StyleSheet.create: imported first in index.ts and in jest setupFiles.
StyleSheet.configure({
  themes,
  settings: { adaptiveThemes: true }, // follow iOS light/dark (spec 10)
});
