export type DataError = 'network' | 'failed';
export type Write = { ok: true } | { ok: false; error: DataError };

// PostgREST resolves (never throws) on a transport failure, with status 0.
export const failure = (res: { status: number }) => ({
  ok: false as const,
  error: (res.status === 0 ? 'network' : 'failed') as DataError,
});
