// Integration test against the local stack (`npx supabase start`): run with `npm run test:functions`.
import { execSync } from 'node:child_process';
import { createHmac } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const env: Record<string, string> = Object.fromEntries(
  execSync('npx supabase status -o env', { stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .split('\n')
    .filter((line) => line.includes('='))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).replace(/^"|"$/g, '')]),
);
const FUNCTION_URL = `${env.API_URL}/functions/v1/delete-account`;
const TABLES = ['results', 'vdot_history', 'plans', 'planned_sessions', 'run_logs'] as const;
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const b64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');
// Email login is off (spec 5), so the test signs the user's access token with the local JWT secret.
function accessToken(userId: string) {
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(
    JSON.stringify({ sub: userId, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 600 }),
  )}`;
  return `${head}.${b64url(createHmac('sha256', env.JWT_SECRET).update(head).digest())}`;
}

/** A user with one row in every table, written as that user (RLS on). */
async function userWithData(email: string) {
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  const id = data.user.id;
  const token = accessToken(id);
  const db = createClient(env.API_URL, env.ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const result = await db.from('results').insert({ user_id: id, distance_m: 5000, duration_s: 1157, result_date: '2026-12-01', source: 'pace' }).select('id').single();
  if (result.error) throw result.error;
  const vdot = await db.from('vdot_history').insert({ user_id: id, vdot: 52, result_id: result.data.id });
  if (vdot.error) throw vdot.error;
  const plan = await db.rpc('create_plan', {
    p_input: {},
    p_weeks: [],
    p_sessions: [{ week_index: 0, session_date: '2027-01-04', kind: 'easy', steps: [] }],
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
const stamp = Date.now();
let a: { id: string; token: string };
let b: { id: string; token: string };

beforeAll(async () => {
  a = await userWithData(`delete-a-${stamp}@test.local`);
  b = await userWithData(`delete-b-${stamp}@test.local`);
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
