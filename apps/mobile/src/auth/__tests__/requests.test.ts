/// <reference types="node" />
import http from 'http';
import type { AddressInfo } from 'net';

import type { Session } from '@supabase/supabase-js';

// The real client, against a small server on this computer.
jest.unmock('@/auth/supabase');
jest.mock('../webCrypto', () => ({}));
jest.mock('@/monitoring/analytics', () => ({ forgetInstall: jest.fn() }));
jest.mock('../e2eToken', () => ({ e2eToken: () => null }));
const mockBrowser = jest.fn();
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: () => mockBrowser() }));

const KEY = 'paceplan-session';
const realTimeout = setTimeout;
const io = () => new Promise((r) => realTimeout(r, 4)); // time for the sockets, which the fake clock does not move

/** Moves the fake clock, letting requests through on the way. */
const pass = async (ms: number) => {
  for (let t = 0; t < ms; t += 200) {
    await jest.advanceTimersByTimeAsync(200);
    await io();
  }
};

const never = undefined as unknown as http.ServerResponse; // until the request comes

type Seen = { method: string; path: string; token: string | null; body: string };
let seen: Seen[] = [];
let answer: (req: Seen, res: http.ServerResponse) => void = () => {};
let server: http.Server;
let port = 0;
const sockets = new Set<import('net').Socket>();
const paths = (part: string) => seen.filter((r) => r.path.includes(part));

const start = () =>
  new Promise<void>((resolve) => {
    server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (d) => (body += d));
      req.on('end', () => {
        const one = { method: req.method ?? '', path: req.url ?? '', token: req.headers.authorization?.replace('Bearer ', '') ?? null, body };
        seen.push(one);
        answer(one, res);
      });
    });
    server.on('connection', (s) => {
      sockets.add(s);
      s.on('close', () => sockets.delete(s));
    });
    server.listen(port, '127.0.0.1', () => {
      port = (server.address() as AddressInfo).port;
      resolve();
    });
  });
const stop = () =>
  new Promise<void>((resolve) => {
    sockets.forEach((s) => s.destroy());
    server.close(() => resolve());
  });

/** The phone's fetch: like expo/fetch, it rejects with a plain Error when it is aborted, whatever the reason. */
const phoneFetch = (input: unknown, init: RequestInit = {}) =>
  new Promise((resolve, reject) => {
    const failed = (e: Error) => new Error(`fetch failed: ${e.message}`);
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, key) => (headers[key] = value));
    const req = http.request(String(input), { method: init.method, headers, agent: false }, (res) => {
      const text = new Promise<string>((done, broken) => {
        let body = '';
        res.on('data', (d) => (body += d));
        res.on('end', () => done(body));
        res.on('error', (e) => broken(failed(e)));
      });
      text.catch(() => {});
      const status = res.statusCode ?? 0;
      resolve({ status, ok: status >= 200 && status < 300, statusText: '', headers: new Headers(), text: () => text, json: async () => JSON.parse(await text) });
    });
    req.on('error', (e) => reject(failed(e)));
    init.signal?.addEventListener('abort', () => req.destroy(new Error('canceled')));
    req.end(init.body as string | undefined);
  });

const json = (res: http.ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const session = (n: string, user = 'u1', secondsLeft = 3600) =>
  ({
    access_token: `access-${n}`,
    refresh_token: `refresh-${n}`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + secondsLeft,
    user: { id: user },
  }) as Session;
const store = (s: Session | null) => (s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY));
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;

/** A server that takes only `access-new`, and gives it for a refresh token. */
const expiredTokenServer = (req: Seen, res: http.ServerResponse) => {
  if (req.path.startsWith('/auth/v1/token')) return json(res, 200, session('new'));
  if (req.token !== 'access-new') return json(res, 401, { code: 'PGRST303', message: 'JWT expired' });
  json(res, 200, [{ id: 1 }]);
};

type Modules = typeof import('../supabase') & typeof import('../auth');
let app: Modules;
/** The app started with what is stored on the phone. */
const launch = () => {
  jest.resetModules();
  app = { ...jest.requireActual<typeof import('../supabase')>('../supabase'), ...jest.requireActual<typeof import('../auth')>('../auth') };
  // After the imports: expo installs its own fetch, which needs the native module.
  Object.defineProperty(globalThis, 'fetch', { value: phoneFetch, configurable: true, writable: true });
};
const open = (s: Session | null) => {
  store(s);
  launch();
};

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'queueMicrotask'] });
  localStorage.clear();
  seen = [];
  port = 0;
  await start();
  process.env.EXPO_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${port}`;
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
  jest.spyOn(console, 'warn').mockImplementation(() => {}); // the client warns about each failed refresh
});
afterEach(async () => {
  await app.supabase.auth.stopAutoRefresh();
  jest.useRealTimers();
  await stop().catch(() => {});
});

describe('a server that does not answer (A27)', () => {
  it.each([
    ['never answers', () => {}],
    ['stops in the middle of an answer', (_: Seen, res: http.ServerResponse) => void res.writeHead(200).write('[{"id":')],
  ])('%s: a read and a write end after 15 s as a missing answer, and are not sent again', async (_name, hang) => {
    answer = hang;
    open(session('old'));
    const ends: number[] = [];
    const read = app.supabase.from('plans').select('id').then((r) => (ends.push(r.status), r));
    const write = app.supabase.from('results').insert({} as never).then((r) => (ends.push(r.status), r));
    await pass(14_000);
    expect(ends).toEqual([]);
    await pass(1_400);
    expect(ends).toEqual([0, 0]);
    await Promise.all([read, write]);
    expect(seen).toHaveLength(2);
  });
});

describe('a token that the server refuses (A74)', () => {
  it('is refreshed once for all requests, and each is repeated once', async () => {
    answer = expiredTokenServer;
    open(session('old'));
    const all = Promise.all([1, 2, 3].map(() => app.supabase.from('plans').select('id')));
    await pass(400);
    expect((await all).map((r) => r.data)).toEqual([[{ id: 1 }], [{ id: 1 }], [{ id: 1 }]]);
    expect(paths('/auth/v1/token')).toHaveLength(1);
    expect(paths('/rest/v1/plans')).toHaveLength(6);
    expect(stored()).toMatchObject({ access_token: 'access-new', refresh_token: 'refresh-new' });

    // The client itself uses what the app stored.
    seen = [];
    const next = app.supabase.from('plans').select('id').then((r) => r);
    await pass(400);
    expect((await next).error).toBeNull();
    expect(seen.map((r) => r.token)).toEqual(['access-new']);
  });

  it('that expires twice is refreshed twice', async () => {
    let good = 1;
    answer = (req, res) => {
      if (req.path.startsWith('/auth/v1/token')) json(res, 200, session(String(good)));
      else if (req.token === `access-${good}`) json(res, 200, []);
      else json(res, 401, { code: 'PGRST303' });
    };
    open(session('old'));
    for (good = 1; good <= 2; good++) {
      const done = app.supabase.from('plans').select('id').then((r) => r);
      await pass(400);
      expect((await done).status).toBe(200);
      expect(paths('/auth/v1/token')).toHaveLength(good);
    }
  });

  it('delete-account is sent again too: it answers 401 before it deletes, and the repeat is for the same account', async () => {
    answer = (req, res) => {
      if (req.path.startsWith('/functions/') && req.token === 'access-new') res.writeHead(204).end();
      else expiredTokenServer(req, res);
    };
    open(session('old'));
    const done = app.deleteAccount();
    await pass(400);
    await expect(done).resolves.toEqual({ ok: true });
    expect(paths('/functions/').map((r) => [r.method, r.token])).toEqual([['POST', 'access-old'], ['POST', 'access-new']]);
    expect(stored()).toBeNull();
  });

  it('a write is sent again as it was, and the server runs it once', async () => {
    answer = expiredTokenServer;
    open(session('old'));
    const write = app.supabase.from('results').insert({ distance_m: 5000 } as never);
    const done = write.then((r) => r);
    await pass(400);
    expect((await done).error).toBeNull();
    const sent = paths('/rest/v1/results');
    expect(sent.map((r) => [r.method, r.token])).toEqual([['POST', 'access-old'], ['POST', 'access-new']]);
    expect(sent[1].body).toBe(sent[0].body);
  });

  it('is refused again: no third try', async () => {
    answer = (req, res) => (req.path.startsWith('/auth/v1/token') ? json(res, 200, session('new')) : json(res, 401, { code: 'PGRST301' }));
    open(session('old'));
    const done = app.supabase.from('plans').select('id').then((r) => r);
    await pass(400);
    expect((await done).status).toBe(401);
    expect(paths('/rest/v1/plans')).toHaveLength(2);
    expect(paths('/auth/v1/token')).toHaveLength(1);
  });

  it.each([
    ['refuses the refresh', (_: Seen, res: http.ServerResponse) => json(res, 400, { error_code: 'refresh_token_not_found' })],
    ['answers it with a page', (_: Seen, res: http.ServerResponse) => void res.writeHead(200).end('<html>')],
  ])('Auth %s: the first answer stands and the session stays', async (_name, auth) => {
    answer = (req, res) => (req.path.startsWith('/auth/v1/token') ? auth(req, res) : json(res, 401, { code: 'PGRST301' }));
    open(session('old'));
    const done = app.supabase.from('plans').select('id').then((r) => r);
    await pass(400);
    expect((await done).status).toBe(401);
    expect(paths('/rest/v1/plans')).toHaveLength(1);
    expect(stored()?.access_token).toBe('access-old');
  });

  it('nothing is repeated for the Auth endpoints, nor without a session', async () => {
    answer = (_, res) => json(res, 401, { error_code: 'bad_jwt' });
    open(session('old'));
    const user = app.supabase.auth.getUser();
    await pass(200);
    expect((await user).error).not.toBeNull();
    expect(seen).toHaveLength(1);

    open(null);
    seen = [];
    const done = app.supabase.from('plans').select('id').then((r) => r);
    await pass(200);
    expect((await done).status).toBe(401);
    expect(seen).toHaveLength(1);
  });

  it.each([
    ['signed out', null],
    ['another account signed in', session('b', 'u2')],
  ])('%s during the refresh: the request is not repeated, and the late session is not stored', async (_name, now) => {
    let late: http.ServerResponse = never;
    answer = (req, res) => {
      if (req.path.startsWith('/auth/v1/token')) late = res;
      else expiredTokenServer(req, res);
    };
    open(session('old'));
    const done = app.supabase.from('plans').select('id').then((r) => r);
    await pass(400);
    store(now);
    json(late, 200, session('new'));
    await pass(400);
    expect((await done).status).toBe(401);
    expect(paths('/rest/v1/plans')).toHaveLength(1);
    expect(stored()).toEqual(now);
  });
});

it('opened offline with an expired token, the first request after the network is back loads, inside the 60 s in which the client refuses to refresh (A26)', async () => {
  await stop();
  open(session('old', 'u1', -60));
  await pass(33_000); // the client gave up
  answer = expiredTokenServer;
  await start();
  // Why the app refreshes by itself. If this fails after an update of supabase-js, refreshSession() may do.
  await expect(app.supabase.auth.refreshSession()).resolves.toMatchObject({ error: { name: 'AuthRetryableFetchError' } });
  expect(seen).toHaveLength(0);

  const done = app.supabase.from('plans').select('id').then((r) => r);
  await pass(400);
  expect((await done).data).toEqual([{ id: 1 }]);
  expect(paths('/auth/v1/token')).toHaveLength(1);
});

describe('signOut (A30)', () => {
  it('offline with an expired token: the session is gone before the call returns, and the app is told', async () => {
    await stop();
    open(session('old', 'u1', -60));
    await pass(2_000); // the client is in its start-up refresh
    const told = jest.fn();
    app.onSessionForgotten(told);
    app.signOut();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(told).toHaveBeenCalledTimes(1);
    await pass(33_000);
    expect(stored()).toBeNull();
    await start().catch(() => {});
  });

  it('a refresh that is answered after it does not bring the session back', async () => {
    let late: http.ServerResponse = never;
    answer = (req, res) => (req.path.startsWith('/auth/v1/token') ? void (late = res) : json(res, 204, null));
    open(session('old', 'u1', -60));
    const events: string[] = [];
    app.supabase.auth.onAuthStateChange((event, s) => void events.push(`${event} ${s ? 'session' : 'none'}`));
    await pass(400);
    app.signOut();
    json(late, 200, session('new'));
    await pass(400);
    expect(stored()).toBeNull();
    expect(events.filter((e) => e.endsWith('session'))).toEqual([]);
  });

  it('does not end a new sign-in made while the client was still starting', async () => {
    let late: http.ServerResponse = never;
    answer = (req, res) => {
      if (req.path.includes('grant_type=refresh_token')) late = res;
      else if (req.path.includes('grant_type=id_token')) json(res, 200, session('b', 'u2'));
      else json(res, 200, {});
    };
    open(session('old', 'u1', -60));
    await pass(400);
    app.signOut();
    const signIn = app.supabase.auth.signInWithIdToken({ provider: 'apple', token: 't' });
    await pass(400);
    expect((await signIn).error).toBeNull();
    json(late, 200, session('new'));
    await pass(400);
    expect(stored()?.user.id).toBe('u2');
  });

  it('a Google sign-in started while the client was still starting works', async () => {
    let late: http.ServerResponse = never;
    answer = (req, res) => {
      if (req.path.includes('grant_type=refresh_token')) late = res;
      else if (req.path.includes('grant_type=pkce')) json(res, 200, session('b', 'u2'));
      else json(res, 200, {});
    };
    open(session('old', 'u1', -60));
    await pass(400);
    app.signOut();
    let back: (result: object) => void = () => {};
    mockBrowser.mockReturnValueOnce(new Promise((resolve) => (back = resolve)));
    const signIn = app.signInWithGoogle();
    await pass(400);
    json(late, 200, session('new')); // the client's start ends while the browser is open
    await pass(400);
    back({ type: 'success', url: 'paceplan://auth/callback?code=c' });
    await pass(400);
    await expect(signIn).resolves.toEqual({ ok: true });
    expect(stored()?.user.id).toBe('u2');
  });

  it('nothing in the client writes the old session back: its refresh timer runs on and finds none', async () => {
    answer = (req, res) => (req.path.startsWith('/auth/v1/token') ? json(res, 200, session('new')) : void res.writeHead(204).end());
    open(session('old'));
    await pass(400);
    app.signOut();
    await pass(400);
    await jest.advanceTimersByTimeAsync(2 * 3_600_000);
    await pass(400);
    expect(stored()).toBeNull();
    expect(seen.map((r) => r.path)).toEqual(['/auth/v1/logout?scope=local']);
  });

  it('ends the session on the server too', async () => {
    answer = (_, res) => void res.writeHead(204).end();
    open(session('old'));
    app.signOut();
    await pass(400);
    expect(seen.map((r) => [r.path, r.token])).toEqual([['/auth/v1/logout?scope=local', 'access-old']]);
  });
});

it.each(['{"access_token":', '"text"', '{}'])('a stored session that cannot be read (%s) counts as none and is removed (A75)', async (value) => {
  answer = (_, res) => json(res, 200, []);
  localStorage.setItem(KEY, value);
  launch();
  expect(app.storedSession()).toBeNull();
  await pass(200);
  expect(localStorage.getItem(KEY)).toBeNull();
});
