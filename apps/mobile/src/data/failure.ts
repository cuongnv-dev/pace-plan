import { leaveIfAccountGone } from '@/auth/auth';
import { reportFailure } from '@/monitoring/errors';

export type DataError = 'network' | 'failed';
/** `partSaved`: the server confirmed a part before the rest failed, so the data on screen is known to be old. */
export type Write = { ok: true } | { ok: false; error: DataError; partSaved?: true };

// PostgREST resolves (never throws) on a transport failure, with status 0.
export function failure(res: { status: number; error?: { code?: string } | null }) {
  if (res.status !== 0) reportFailure('data', { status: res.status, code: res.error?.code });
  if (res.error?.code === '23503') void leaveIfAccountGone(); // a row that this one points to is missing: maybe the user
  return { ok: false as const, error: (res.status === 0 ? 'network' : 'failed') as DataError };
}
