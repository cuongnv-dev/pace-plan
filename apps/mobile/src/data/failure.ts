import { reportFailure } from '@/monitoring/errors';

export type DataError = 'network' | 'failed';
export type Write = { ok: true } | { ok: false; error: DataError };

// PostgREST resolves (never throws) on a transport failure, with status 0.
export function failure(res: { status: number; error?: { code?: string } | null }) {
  if (res.status !== 0) reportFailure('data', { status: res.status, code: res.error?.code });
  return { ok: false as const, error: (res.status === 0 ? 'network' : 'failed') as DataError };
}
