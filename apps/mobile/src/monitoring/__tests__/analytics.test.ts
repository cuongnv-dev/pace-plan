import { AppState, type AppStateStatus } from 'react-native';

type Handler = (state: AppStateStatus) => void;

/** A fresh copy of the module (it keeps the client), with the SDK mock and the AppState listener it registered. */
function load() {
  let loaded!: { analytics: typeof import('../analytics'); PostHog: jest.Mock; changes: Handler[] };
  jest.isolateModules(() => {
    const changes: Handler[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, handler: Handler) => {
      changes.push(handler);
      return { remove: jest.fn() };
    }) as never);
    loaded = {
      analytics: jest.requireActual('../analytics'),
      PostHog: jest.requireMock('posthog-react-native').default,
      changes,
    };
  });
  return loaded;
}
const captured = (PostHog: jest.Mock) => PostHog.mock.results.flatMap((r) => r.value.capture.mock.calls);

beforeEach(() => {
  jest.clearAllMocks();
  process.env.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
  globalThis.localStorage = { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() } as never;
});
afterAll(() => delete process.env.EXPO_PUBLIC_POSTHOG_KEY);

describe('startAnalytics', () => {
  it('creates the client with exactly the anonymous options', () => {
    const { analytics, PostHog } = load();
    analytics.startAnalytics();
    expect(PostHog).toHaveBeenCalledWith('phc_test', {
      host: 'https://eu.i.posthog.com',
      customStorage: localStorage,
      personProfiles: 'never',
      disableGeoip: true,
      captureAppLifecycleEvents: false,
      preloadFeatureFlags: false,
      disableRemoteFeatureFlags: true,
      disableSurveys: true,
      enableSessionReplay: false,
      disabled: __DEV__,
    });
  });

  it('sends app_opened once, with no properties', () => {
    const { analytics, PostHog } = load();
    analytics.startAnalytics();
    expect(captured(PostHog)).toEqual([['app_opened']]);
  });

  it('coming back from Control Center or a sheet (inactive) is not a new open', () => {
    const { analytics, PostHog, changes } = load();
    analytics.startAnalytics();
    for (const s of ['inactive', 'active'] as const) changes[0](s);
    expect(captured(PostHog)).toHaveLength(1);
  });

  it('coming back from the background is a new open, once', () => {
    const { analytics, PostHog, changes } = load();
    analytics.startAnalytics();
    for (const s of ['inactive', 'background', 'inactive', 'active', 'inactive', 'active'] as const) changes[0](s);
    expect(captured(PostHog)).toEqual([['app_opened'], ['app_opened']]);
  });

  it('without a key it creates no client and listens to nothing', () => {
    delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
    const { analytics, PostHog, changes } = load();
    analytics.startAnalytics();
    analytics.track('plan_created');
    analytics.forgetInstall();
    expect(PostHog).not.toHaveBeenCalled();
    expect(changes).toHaveLength(0);
  });

  it('a client that fails to start never throws, and track stays silent', () => {
    const { analytics, PostHog } = load();
    PostHog.mockImplementationOnce(() => {
      throw new Error('storage');
    });
    expect(() => analytics.startAnalytics()).not.toThrow();
    expect(() => analytics.track('plan_created')).not.toThrow();
  });

  it('starting twice makes one client', () => {
    const { analytics, PostHog } = load();
    analytics.startAnalytics();
    analytics.startAnalytics();
    expect(PostHog).toHaveBeenCalledTimes(1);
  });
});

describe('track and forgetInstall', () => {
  it('track sends the event name and nothing else', () => {
    const { analytics, PostHog } = load();
    analytics.startAnalytics();
    analytics.track('vdot_updated');
    expect(captured(PostHog).at(-1)).toEqual(['vdot_updated']);
  });

  it('forgetInstall resets the anonymous id', () => {
    const { analytics, PostHog } = load();
    analytics.startAnalytics();
    analytics.forgetInstall();
    expect(PostHog.mock.results[0].value.reset).toHaveBeenCalledTimes(1);
  });
});
