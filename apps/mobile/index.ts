// Order matters: StyleSheet.configure and i18n init run before any screen module loads (same order as jest setupFiles).
import './src/theme/unistyles';
import './src/i18n';
import 'expo-router/entry';
