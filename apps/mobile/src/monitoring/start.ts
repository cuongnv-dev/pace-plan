// Order matters: error reporting first (its own module), then analytics, whose SDK and Expo modules load now (Metro does not defer requires).
import './startErrors';

import { startAnalytics } from './analytics';

// A module of its own: index.ts imports it first, so it runs before the app's other imports load.
startAnalytics();
