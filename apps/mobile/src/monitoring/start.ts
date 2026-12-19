import { initErrorReporting } from './errors';

// A module of its own: index.ts imports it first, so it runs before the app's other imports load.
initErrorReporting();
