// Order matters: monitoring starts first, so an error while the other modules load is still reported.
// Then StyleSheet.configure and i18n init run before any screen module loads (same order as jest setupFiles).
import './src/monitoring/start';
import './src/theme/unistyles';
import './src/i18n';
import 'expo-router/entry';
