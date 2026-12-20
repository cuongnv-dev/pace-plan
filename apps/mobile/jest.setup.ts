// The real client needs env vars and native storage; tests use src/auth/__mocks__/supabase.ts.
jest.mock('@/auth/supabase');

// The real SDK needs its native module; monitoring tests assert on these calls.
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), captureMessage: jest.fn() }));

// The real client needs native storage and the network; monitoring tests assert on these calls.
jest.mock('posthog-react-native', () => ({ __esModule: true, default: jest.fn(() => ({ capture: jest.fn(), reset: jest.fn() })) }));
jest.mock('expo-sqlite/localStorage/install', () => ({}));
const stored = new Map<string, string>();
globalThis.localStorage = {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
  clear: () => stored.clear(),
} as Storage;

// The real module needs HealthKit; tests set what each call returns.
jest.mock('./modules/health-runs', () => ({
  isAvailable: jest.fn(() => true),
  deviceId: jest.fn(() => 'phone-1'),
  requestAccess: jest.fn(async () => {}),
  readRuns: jest.fn(async () => ({ runs: [], deleted: [], anchor: '' })),
}));

// The real module talks to the native updater; tests set what it reports.
jest.mock('expo-updates', () => ({
  useUpdates: jest.fn(() => ({ isUpdatePending: false })),
  checkForUpdateAsync: jest.fn(async () => ({ isAvailable: false })),
  fetchUpdateAsync: jest.fn(async () => ({ isNew: true })),
  reloadAsync: jest.fn(async () => {}),
}));
