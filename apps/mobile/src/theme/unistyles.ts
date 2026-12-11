import { StyleSheet } from 'react-native-unistyles';

import { dark } from './themes';

const themes = { dark };

type AppThemes = typeof themes;

declare module 'react-native-unistyles' {
  export interface UnistylesThemes extends AppThemes {}
}

// Must run before any StyleSheet.create: imported first in index.ts and in jest setupFiles.
StyleSheet.configure({
  themes,
  settings: { initialTheme: 'dark' }, // dark only (spec 10); app.json sets userInterfaceStyle "dark"
});
