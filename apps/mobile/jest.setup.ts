// The real client needs env vars and native storage; tests use src/auth/__mocks__/supabase.ts.
jest.mock('@/auth/supabase');

// The real SDK needs its native module; monitoring tests assert on these calls.
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), captureMessage: jest.fn() }));

// The real client needs native storage and the network; monitoring tests assert on these calls.
jest.mock('posthog-react-native', () => ({ __esModule: true, default: jest.fn(() => ({ capture: jest.fn(), reset: jest.fn() })) }));
jest.mock('expo-sqlite/localStorage/install', () => ({}));

// The real module needs HealthKit; tests set what each call returns.
jest.mock('./modules/health-runs', () => ({ isAvailable: jest.fn(() => true), requestAccess: jest.fn(), readRuns: jest.fn() }));
