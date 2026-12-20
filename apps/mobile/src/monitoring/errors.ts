import * as Sentry from '@sentry/react-native';

type Event = Sentry.ErrorEvent;
type Breadcrumb = Sentry.Breadcrumb;

// PostgREST filters (distance, time, date) travel in the query string of a request URL.
const QUERY_KEYS = new Set(['http.query', 'http.fragment', 'query_string', 'fragment']);

/** One rule for every string anywhere in an event: cut a query or fragment (`?…`, `#…`) up to the next space. */
function clean(value: unknown): unknown {
  if (typeof value === 'string') return value.replace(/[?#]\S+/g, '');
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !QUERY_KEYS.has(key))
        .map(([key, v]) => [key, clean(v)]),
    );
  return value;
}

export const scrubBreadcrumb = (crumb: Breadcrumb): Breadcrumb | null =>
  crumb.category === 'console' ? null : (clean(crumb) as Breadcrumb);

export function scrubEvent(event: Event): Event {
  const cleaned = clean(event) as Event;
  delete cleaned.user;
  // A thrown plain object (e.g. a PostgREST error) is stored whole in extra.__serialized__, row values included.
  delete cleaned.extra;
  return cleaned;
}

/** Reports a refused request by status and error code only: a database message or detail can hold the row. */
export function reportFailure(area: 'data' | 'auth' | 'delete-account' | 'health', f: { status?: number; code?: string }): void {
  const parts = [f.status, f.code].filter((p) => p !== undefined && p !== '');
  Sentry.captureMessage(`${area} failed${parts.length ? `: ${parts.join(' ')}` : ''}`, 'error');
}

export function initErrorReporting(): void {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn || __DEV__) return;
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    // The native SDK would record full URLs, and beforeSend never sees a native crash.
    enableNetworkBreadcrumbs: false,
    // The native SDK records touches (button titles), screen titles and device events, and its crashes skip beforeSend.
    enableAutoBreadcrumbTracking: false,
    // Nothing leaves the phone without an error (the privacy text promises it).
    enableAutoSessionTracking: false,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  });
}
