// The real client needs env vars and native storage; tests use src/auth/__mocks__/supabase.ts.
jest.mock('@/auth/supabase');

// The real SDK needs its native module; monitoring tests assert on these calls.
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), captureMessage: jest.fn() }));
