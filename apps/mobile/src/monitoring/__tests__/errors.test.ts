import * as Sentry from '@sentry/react-native';

import { initErrorReporting, reportFailure, scrubBreadcrumb, scrubEvent } from '../errors';

const url = 'https://x.supabase.co/rest/v1/results?distance_m=eq.5000&duration_s=eq.1200&result_date=eq.2026-12-19';
const sentry = jest.mocked(Sentry);

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.EXPO_PUBLIC_SENTRY_DSN;
});

describe('scrubBreadcrumb', () => {
  it('keeps no query string in a breadcrumb', () => {
    const crumb = scrubBreadcrumb({ category: 'fetch', data: { url, method: 'GET', status_code: 500 } });
    expect(crumb?.data).toEqual({ url: 'https://x.supabase.co/rest/v1/results', method: 'GET', status_code: 500 });
  });

  it('drops console breadcrumbs', () => expect(scrubBreadcrumb({ category: 'console', message: 'weight 65' })).toBeNull());

  it('cuts a query or fragment from a navigation path too', () => {
    const crumb = scrubBreadcrumb({ category: 'navigation', data: { from: '/a?x=1200', to: '/b#h=1200' } });
    expect(crumb?.data).toEqual({ from: '/a', to: '/b' });
  });
});

describe('scrubEvent', () => {
  it('cleans an event: user, request query and breadcrumbs added by the native SDK', () => {
    const event = scrubEvent({
      user: { id: 'u1' },
      request: { url, query_string: 'duration_s=eq.1200' },
      breadcrumbs: [{ data: { url, 'http.query': 'duration_s=eq.1200', 'http.fragment': 'u1' } }],
      contexts: { trace: { data: { 'http.url': url } } },
      spans: [{ description: `GET ${url}` }],
    } as never);
    expect(JSON.stringify(event)).not.toMatch(/1200|u1|5000|2026/);
    expect(event.user).toBeUndefined();
  });
});

describe('scrubEvent function names', () => {
  it("keeps the SDK's '?' function name of an unknown frame", () => {
    const event = scrubEvent({ exception: { values: [{ stacktrace: { frames: [{ function: '?', filename: `${url}` }] } }] } } as never);
    expect(event.exception?.values?.[0]?.stacktrace?.frames?.[0]).toEqual({ function: '?', filename: 'https://x.supabase.co/rest/v1/results' });
  });
});

describe('scrubEvent extras', () => {
  it('drops extra: a thrown plain object is stored whole in extra.__serialized__', () => {
    const event = scrubEvent({ extra: { __serialized__: { details: 'Failing row contains (5000, 1157, 2026-12-19)' } } } as never);
    expect(JSON.stringify(event)).not.toMatch(/1157|5000/);
    expect(event.extra).toBeUndefined();
  });
});

describe('reportFailure', () => {
  it('reports status and code only', () => {
    reportFailure('data', { status: 409, code: '23505' });
    expect(sentry.captureMessage).toHaveBeenCalledWith('data failed: 409 23505', 'error');
  });

  it.each([
    ['data', { status: 200 }, 'data failed: 200'],
    ['auth', {}, 'auth failed'],
    ['delete-account', { status: 500 }, 'delete-account failed: 500'],
  ] as const)('builds the message from the parts that exist (%s)', (area, f, message) => {
    reportFailure(area, f);
    expect(sentry.captureMessage).toHaveBeenCalledWith(message, 'error');
  });
});

describe('initErrorReporting', () => {
  it('leaves Sentry untouched without a DSN', () => {
    initErrorReporting();
    expect(sentry.init).not.toHaveBeenCalled();
  });

  it('sends nothing but errors, and no query or user', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://k@o0.ingest.de.sentry.io/1';
    Object.assign(globalThis, { __DEV__: false });
    initErrorReporting();
    Object.assign(globalThis, { __DEV__: true });
    expect(sentry.init).toHaveBeenCalledWith({
      dsn: 'https://k@o0.ingest.de.sentry.io/1',
      sendDefaultPii: false,
      enableNetworkBreadcrumbs: false,
      enableAutoBreadcrumbTracking: false,
      enableAutoSessionTracking: false,
      beforeSend: scrubEvent,
      beforeBreadcrumb: scrubBreadcrumb,
    });
  });

  it('stays off in development even with a DSN', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://k@o0.ingest.de.sentry.io/1';
    initErrorReporting();
    expect(sentry.init).not.toHaveBeenCalled();
  });
});
