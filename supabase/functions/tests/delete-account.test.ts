// Integration test against the local stack (`npx supabase start`): run with `npm run test:functions`.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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
