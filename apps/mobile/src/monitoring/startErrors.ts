import { initErrorReporting } from './errors';

// A module of its own: start.ts imports it before analytics, so a failure while loading analytics is still reported.
initErrorReporting();
