// Integration test against the local stack (`npx supabase start`): run with `npm run test:functions`.
import { generateKeyPairSync, verify } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { admin, env, qaUser } from './local';

const FUNCTION_URL = `${env.API_URL}/functions/v1/delete-account`;
const TABLES = ['results', 'vdot_history', 'plans', 'planned_sessions', 'run_logs'] as const;

/** A user with one row in every table, written as that user (RLS on). */
async function userWithData() {
  const { id, db, token } = await qaUser();
  const result = await db.from('results').insert({ user_id: id, distance_m: 5000, duration_s: 1157, result_date: '2026-12-01', source: 'pace' }).select('id').single();
  if (result.error) throw result.error;
  const vdot = await db.from('vdot_history').insert({ user_id: id, vdot: 52, result_id: result.data.id });
  if (vdot.error) throw vdot.error;
  const plan = await db.rpc('create_plan', {
    p_input: {},
    p_weeks: [{}],
    p_sessions: [{ week_index: 0, session_date: '2027-01-04', kind: 'easy', steps: [{}] }],
    p_peak_km: 40,
    p_max_long_run_km: 20,
    p_disclaimer_accepted: true,
  });
  if (plan.error) throw plan.error;
  const session = await db.from('planned_sessions').select('id').eq('plan_id', plan.data).single();
  if (session.error) throw session.error;
  const log = await db.from('run_logs').insert({ user_id: id, session_id: session.data.id, run_date: '2027-01-04', distance_m: 8000, duration_s: 2700, feel: 'ok', health_uuid: crypto.randomUUID(), started_at: '2027-01-04T07:00:00Z' });
  if (log.error) throw log.error;
  return { id, token };
}

async function rowCounts(userId: string) {
  const counts: Record<string, number | null> = {};
  for (const table of TABLES) {
    const { count, error } = await admin.from(table).select('id', { count: 'exact', head: true }).eq('user_id', userId);
    if (error) throw error;
    counts[table] = count;
  }
  return counts;
}

const none = Object.fromEntries(TABLES.map((t) => [t, 0]));
const one = Object.fromEntries(TABLES.map((t) => [t, 1]));
let a: { id: string; token: string };
let b: { id: string; token: string };

beforeAll(async () => {
  a = await userWithData();
  b = await userWithData();
});
// a is gone when the delete test passes; deleting again only matters after a failure.
afterAll(async () => {
  await Promise.all([a, b].filter(Boolean).map((u) => admin.auth.admin.deleteUser(u.id)));
});

describe('delete-account', () => {
  it('refuses a call without a token', async () => {
    const res = await fetch(FUNCTION_URL, { method: 'POST' });
    expect(res.status).toBe(401);
  });

  it('refuses a call with only the anon key (no user)', async () => {
    const res = await fetch(FUNCTION_URL, { method: 'POST', headers: { Authorization: `Bearer ${env.ANON_KEY}` } });
    expect(res.status).toBe(401);
    expect(await rowCounts(a.id)).toEqual(one);
  });

  it("deletes the caller and all their data, and nobody else's", async () => {
    expect(await rowCounts(a.id)).toEqual(one);
    const res = await fetch(FUNCTION_URL, { method: 'POST', headers: { Authorization: `Bearer ${a.token}` } });
    expect(res.status).toBe(204);
    const { data } = await admin.auth.admin.getUserById(a.id);
    expect(data.user).toBeNull();
    expect(await rowCounts(a.id)).toEqual(none);
    expect(await rowCounts(b.id)).toEqual(one);
  });
});

// The local Auth cannot be made to fail for one test, so here the function itself runs in Node against an Auth that answers as told.
vi.mock('jsr:@supabase/supabase-js@2', () => import('@supabase/supabase-js'));

describe('delete-account when sign-in answers something else', () => {
  it.each([
    [401, { code: 'no_authorization', msg: 'no token' }, 401],
    [403, { code: 'bad_jwt', msg: 'expired' }, 401],
    [403, { code: 'user_not_found', msg: 'gone' }, 401],
    [403, { code: 'session_not_found', msg: 'signed out' }, 401],
    [429, { code: 'over_request_rate_limit', msg: 'slow down' }, 503],
    [500, { code: 'unexpected_failure', msg: 'database' }, 503],
    [503, {}, 503],
  ])('%i %o gives %i', async (status, body, expected) => {
    const asked: string[] = [];
    const auth = createServer((req, res) => {
      asked.push(`${req.method} ${req.url}`);
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    });
    await new Promise<void>((done) => auth.listen(0, '127.0.0.1', done));
    try {
      const handle = await loadFunction(`http://127.0.0.1:${(auth.address() as AddressInfo).port}`);
      const res = await handle(new Request('http://function', { method: 'POST', headers: { Authorization: 'Bearer token' } }));
      expect(res.status).toBe(expected);
      expect(new Set(asked)).toEqual(new Set(['GET /auth/v1/user'])); // nobody was deleted
    } finally {
      auth.close();
    }
  });

  it('no answer at all gives 503', async () => {
    const handle = await loadFunction('http://127.0.0.1:9'); // nothing listens there
    const res = await handle(new Request('http://function', { method: 'POST', headers: { Authorization: 'Bearer token' } }));
    expect(res.status).toBe(503);
  });
});

describe('delete-account with an Apple code', () => {
  const UID = '00000000-0000-4000-8000-000000000001';
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const secrets = { APPLE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), APPLE_KEY_ID: 'KEY1', APPLE_TEAM_ID: 'TEAM1' };
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const tokens = (sub: string) => Response.json({ refresh_token: 'refresh-1', id_token: `${part({})}.${part({ sub })}.x` });

  /** Deletes the account of Apple user `apple-1`; `apple` answers in Apple's place. Returns every call in order. */
  async function run(apple: (url: string) => Response, { env = secrets as Record<string, string>, body = { appleCode: 'code-1' } as object | null } = {}) {
    const calls: { url: string; form: Record<string, string> }[] = [];
    const auth = createServer((req, res) => {
      calls.push({ url: `${req.method} ${req.url}`, form: {} });
      const user = { id: UID, identities: [{ provider: 'apple', identity_data: { sub: 'apple-1' } }] };
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(user));
    });
    await new Promise<void>((done) => auth.listen(0, '127.0.0.1', done));
    const realFetch = globalThis.fetch;
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const handle = await loadFunction(`http://127.0.0.1:${(auth.address() as AddressInfo).port}`, env);
      vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input instanceof Request ? input.url : input);
        if (!url.startsWith('https://appleid.apple.com/')) return realFetch(input, init);
        calls.push({ url, form: Object.fromEntries(new URLSearchParams(String(init?.body))) });
        return apple(url);
      });
      const res = await handle(new Request('http://function', { method: 'POST', headers: { Authorization: 'Bearer token' }, body: body && JSON.stringify(body) }));
      return { status: res.status, calls, urls: calls.map((c) => c.url).filter((u) => u !== LOOKUP), logged: log.mock.calls.length };
    } finally {
      vi.unstubAllGlobals();
      log.mockRestore();
      auth.close();
    }
  }
  const USER = 'GET /auth/v1/user';
  const LOOKUP = `GET /auth/v1/admin/users/${UID}`; // supabase-js's own, before each DELETE
  const DELETE = `DELETE /auth/v1/admin/users/${UID}`;
  const TOKEN = 'https://appleid.apple.com/auth/token';
  const REVOKE = 'https://appleid.apple.com/auth/revoke';

  it('exchanges the code, revokes the token, then deletes the user', async () => {
    const { status, calls, urls, logged } = await run((url) => (url === TOKEN ? tokens('apple-1') : new Response(null)));
    expect(status).toBe(204);
    expect(urls).toEqual([USER, TOKEN, REVOKE, DELETE]);
    expect(logged).toBe(0);
    expect(calls[1].form).toMatchObject({ client_id: 'com.cuongnv.paceplan', code: 'code-1', grant_type: 'authorization_code' });
    expect(calls[2].form).toMatchObject({ client_id: 'com.cuongnv.paceplan', token: 'refresh-1', token_type_hint: 'refresh_token' });
  });

  it('signs the client secret as Apple asks: ES256, our key and team, valid now and not for long', async () => {
    const { calls } = await run((url) => (url === TOKEN ? tokens('apple-1') : new Response(null)));
    const [head, claims, signature] = calls[1].form.client_secret.split('.');
    const read = (text: string) => JSON.parse(Buffer.from(text, 'base64url').toString());
    expect(read(head)).toEqual({ alg: 'ES256', kid: 'KEY1' });
    const { iat, exp, ...rest } = read(claims);
    expect(rest).toEqual({ iss: 'TEAM1', aud: 'https://appleid.apple.com', sub: 'com.cuongnv.paceplan' });
    expect(Math.abs(iat - Date.now() / 1000)).toBeLessThan(10);
    expect(exp - iat).toBe(300);
    expect(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))).toBe(true);
  });

  it("never revokes another Apple account's token, and still deletes the caller", async () => {
    const { status, urls, logged } = await run(() => tokens('apple-2'));
    expect(status).toBe(204);
    expect(urls).toEqual([USER, TOKEN, DELETE]);
    expect(logged).toBe(1);
  });

  it.each([
    ['refuses the code', [TOKEN], () => Response.json({ error: 'invalid_grant' }, { status: 400 })],
    ['refuses to revoke', [TOKEN, REVOKE], (url: string) => (url === TOKEN ? tokens('apple-1') : new Response(null, { status: 500 }))],
    ['cannot be reached', [TOKEN], () => { throw new TypeError('fetch failed'); }],
  ])('deletes the user all the same when Apple %s, and logs it', async (_name, asked, apple) => {
    const { status, urls, logged } = await run(apple);
    expect(status).toBe(204);
    expect(urls).toEqual([USER, ...asked, DELETE]);
    expect(logged).toBe(1);
  });

  it('deletes the user all the same when the Apple key is not set, and logs it', async () => {
    const { status, urls, logged } = await run(() => tokens('apple-1'), { env: {} });
    expect(status).toBe(204);
    expect(urls).toEqual([USER, DELETE]);
    expect(logged).toBe(1);
  });

  it.each([null, {}, { appleCode: 5 }])('does not ask Apple without a code (body %o)', async (body) => {
    const { status, urls, logged } = await run(() => tokens('apple-1'), { body });
    expect(status).toBe(204);
    expect(urls).toEqual([USER, DELETE]);
    expect(logged).toBe(0);
  });
});

/** The request handler of index.ts, started as the Edge Function runtime does, with Supabase at `url` and these Apple secrets. */
async function loadFunction(url: string, secrets: Record<string, string> = {}) {
  let handler: ((req: Request) => Promise<Response>) | undefined;
  const get = (name: string) => (name === 'SUPABASE_URL' ? url : name.startsWith('APPLE_') ? secrets[name] : 'key');
  vi.stubGlobal('Deno', { env: { get }, serve: (h: typeof handler) => (handler = h) });
  vi.resetModules();
  await import('../delete-account/index');
  vi.unstubAllGlobals();
  if (!handler) throw new Error('index.ts did not start a server');
  return handler;
}
