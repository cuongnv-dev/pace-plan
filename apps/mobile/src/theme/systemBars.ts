import { Platform } from 'react-native';

/** From iOS 26 the system draws the tab bar (glass) and blurs what scrolls under the status bar; before it, the app gives both a background. */
export const systemDrawsBars = (): boolean => parseInt(String(Platform.Version), 10) >= 26;
