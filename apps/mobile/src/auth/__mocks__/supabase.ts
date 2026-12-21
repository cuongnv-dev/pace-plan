// Jest stand-in for the Supabase client (jest.setup.ts mocks the module for every test): no network, no env vars.

/** A PostgREST query stand-in: every builder call returns itself and records it; awaiting it gives `result`. */
export function fakeQuery(result: { data?: unknown; error?: unknown; status?: number }) {
  const calls: [string, unknown[]][] = [];
  const done = { data: null, error: null, status: 200, ...result };
  const query: Record<string, unknown> = {
    calls,
    then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(done).then(resolve, reject),
  };
  for (const m of ['select', 'insert', 'upsert', 'update', 'delete', 'eq', 'gte', 'in', 'match', 'order', 'range', 'limit', 'single', 'maybeSingle'])
    query[m] = (...args: unknown[]) => {
      calls.push([m, args]);
      return query;
    };
  return query as unknown as {
    calls: [string, unknown[]][];
  } & PromiseLike<unknown>;
}

export const REQUEST_TIMEOUT_MS = 15_000;
export const storedSession = jest.fn(() => null);
const forgotten = new Set<() => void>();
export const onSessionForgotten = jest.fn((listener: () => void) => {
  forgotten.add(listener);
  return () => void forgotten.delete(listener);
});
export const forgetSession = jest.fn(() => {
  forgotten.forEach((listener) => listener());
  return null;
});

export const supabase = {
  auth: {
    onAuthStateChange: jest.fn(() => ({
      data: { subscription: { unsubscribe: jest.fn() } },
    })),
    signInWithOAuth: jest.fn(),
    signInWithIdToken: jest.fn(),
    exchangeCodeForSession: jest.fn(),
    setSession: jest.fn(),
    getUser: jest.fn(async () => ({ data: { user: { id: 'u1' } }, error: null })),
    admin: { signOut: jest.fn(async () => ({ data: null, error: null })) },
  },
  functions: { invoke: jest.fn() },
  from: jest.fn(() => fakeQuery({})), // a new user: every table empty
  rpc: jest.fn(),
};
