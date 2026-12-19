import { e2eToken } from '../e2eToken';

// Jest has no native SettingsManager: stand in for UserDefaults holding `-e2eToken jwt`.
const mockDefaults: Record<string, string> = {};
jest.mock('react-native/Libraries/Settings/NativeSettingsManager', () => ({
  getConstants: () => ({ settings: mockDefaults }),
}));

const original = process.env.EXPO_PUBLIC_E2E;

afterEach(() => {
  delete mockDefaults.e2eToken;
  if (original === undefined) delete process.env.EXPO_PUBLIC_E2E;
  else process.env.EXPO_PUBLIC_E2E = original;
});

describe('e2eToken', () => {
  it('is null in a normal build, even when a launch argument is present', () => {
    delete process.env.EXPO_PUBLIC_E2E;
    mockDefaults.e2eToken = 'jwt';
    expect(e2eToken()).toBeNull();
  });

  it('returns the launch argument in an E2E build', () => {
    process.env.EXPO_PUBLIC_E2E = '1';
    mockDefaults.e2eToken = 'jwt';
    expect(e2eToken()).toBe('jwt');
  });

  it('is null in an E2E build started without the argument', () => {
    process.env.EXPO_PUBLIC_E2E = '1';
    expect(e2eToken()).toBeNull();
  });
});
