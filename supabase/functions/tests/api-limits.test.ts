// How much the real API takes, and what two requests at once do. The runs go through the app's own apps/mobile/src/data/runsApi;
// the requests of planApi and vdotApi are written again here: keep them the same. Runs against the local stack; the cloud may have other limits for the length of a URL.
import { randomUUID } from 'node:crypto';

import { generatePlan, type PlanInput, type RunLog } from '@paceplan/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fromPlanRows, toPlanRows } from '../../../apps/mobile/src/data/planRows.logic';
import { admin, env, qaUser } from './local';

/** The client of the signed-in user, and the codes of the failures the app reported. */
const phone = vi.hoisted(() => ({ db: null as unknown, codes: [] as unknown[] }));
vi.mock('@/auth/supabase', () => ({
  get supabase() { return phone.db; },
}));
vi.mock('@/auth/auth', () => ({ leaveIfAccountGone: async () => {} }));
vi.mock('@/monitoring/errors', () => ({ reportFailure: (_kind: string, { code }: { code?: string }) => phone.codes.push(code) }));

import { addRuns, deleteRuns, fillRuns, linkRuns, loadRuns, moveAnswers } from '../../../apps/mobile/src/data/runsApi';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 }); // a busy machine must not look like a failure

let user: Awaited<ReturnType<typeof qaUser>>;
beforeEach(async () => {
  user = await qaUser();
  phone.db = user.db;
  phone.codes = [];
});
afterEach(async () => {
  await admin.auth.admin.deleteUser(user.id); // its rows go with it
});

const FIRST = '2027-01-04';
/** `count` runs one hour apart, oldest first. */
const manyRuns = (count: number) =>
  Array.from({ length: count }, (_, i): RunLog => {
    const startMs = Date.parse(`${FIRST}T00:00:00Z`) + i * 3_600_000;
    const startedAt = new Date(startMs).toISOString();
    return { uuid: randomUUID(), startedAt, date: startedAt.slice(0, 10), distanceM: 8000, durationS: 2700, endedAt: new Date(startMs + 3_000_000).toISOString(), avgHr: null, sessionId: null, freeRun: false };
  });
const OK = { ok: true };

async function count(table: string) {
  const res = await admin.from(table).select('user_id', { count: 'exact', head: true }).eq('user_id', user.id);
  if (res.error) throw res.error;
  return res.count;
}

/** The two largest plans the app makes: HM has the most sessions, the FM Basic plan the most text. */
const HM: PlanInput = {
  goal: 'HM', today: '2027-07-13', raceDate: '2028-01-11', goalTimeS: 6000, runsPerWeek: 7, longRunDay: 1, currentKmPerWeek: 148.1, longestRunKm: 44.3, vdot: 64.4,
};
const BASIC: PlanInput = {
  goal: 'FM', today: '2027-03-06', raceDate: '2027-09-04', goalTimeS: 13000, runsPerWeek: 6, longRunDay: 6, currentKmPerWeek: 176.8, longestRunKm: 29.9, vdot: 81.1, longestRunMin: 150, fmPlan: 'basic',
};
const createPlan = (input: PlanInput) => user.db.rpc('create_plan', { p_input: input, ...toPlanRows(generatePlan(input)), p_disclaimer_accepted: true });

describe('runs', () => {
  it.each([100, 182, 250, 400])('deletes %i runs', async (n) => {
    const runs = manyRuns(n);
    expect(await addRuns(user.id, runs)).toEqual(OK);
    expect(await deleteRuns(runs.map((r) => r.uuid))).toEqual(OK);
    expect(await count('run_logs')).toBe(0);
  });

  it.each([200, 1000])('stores %i runs in one request, and the same again changes nothing', async (n) => {
    const runs = manyRuns(n);
    expect(await addRuns(user.id, runs)).toEqual(OK);
    expect(await linkRuns(user.id, [{ ...runs[0], freeRun: true }])).toEqual(OK);
    expect(await addRuns(user.id, runs)).toEqual(OK);
    expect(await fillRuns(user.id, runs.map((r) => ({ ...r, avgHr: 150 })))).toEqual(OK);
    expect(await count('run_logs')).toBe(n);
    expect(await loadRuns(FIRST)).toEqual({ ok: true, runs: runs.map((r, i) => ({ ...r, avgHr: 150, freeRun: i === 0 })) });
  });

  it.each([1000, 1001, 2500])('reads %i runs from one day on, the newest included', async (n) => {
    const runs = manyRuns(n);
    for (let i = 0; i < n; i += 1000) expect(await addRuns(user.id, runs.slice(i, i + 1000))).toEqual(OK);
    expect(await loadRuns(FIRST)).toEqual({ ok: true, runs });
  });

  it('moves the sessions of a whole plan to new runs in one request, all or nothing', async () => {
    expect((await createPlan(HM)).error).toBeNull();
    const ids = (await user.db.from('planned_sessions').select('id').order('id')).data?.map((x) => x.id as number) ?? [];
    const old = manyRuns(ids.length).map((r, i) => ({ ...r, sessionId: ids[i] }));
    expect(await moveAnswers(user.id, old)).toEqual(OK);
    const again = old.map((r) => ({ ...r, uuid: randomUUID() }));
    const stored = async () => (await loadRuns(FIRST) as { runs: RunLog[] }).runs.filter((r) => r.sessionId !== null).map((r) => r.uuid);

    // The new runs first: refused, and every old run still has its session.
    expect(await moveAnswers(user.id, [...again, ...old.map((r) => ({ ...r, sessionId: null }))])).toEqual({ ok: false, error: 'failed' });
    expect(await stored()).toEqual(old.map((r) => r.uuid));
    expect(await count('run_logs')).toBe(old.length);

    expect(await moveAnswers(user.id, [...old.map((r) => ({ ...r, sessionId: null })), ...again])).toEqual(OK);
    expect(await stored()).toEqual(again.map((r) => r.uuid));
  });
});

describe('create_plan', () => {
  it.each([
    ['HM', HM, 183],
    ['FM Basic', BASIC, 157],
  ])('saves the largest %s plan and reads it back equal', async (_name, input, sessions) => {
    const plan = generatePlan(input);
    expect(plan.weeks.flatMap((w) => w.sessions)).toHaveLength(sessions);
    const created = await createPlan(input);
    expect(created.error).toBeNull();
    const row = await user.db.from('plans').select('id, input, weeks, peak_km, max_long_run_km').eq('status', 'active').maybeSingle();
    const stored = await user.db.from('planned_sessions').select('id, week_index, session_date, kind, steps').eq('plan_id', created.data);
    expect(row.data?.id).toBe(created.data);
    expect(row.data?.input).toEqual(input);
    expect(fromPlanRows(row.data as never, stored.data as never)).toEqual(plan);
  });

  it.each([
    ['the first plan', false],
    ['a plan that replaces another', true],
  ])('10 calls at once for %s leave one active plan, and every plan is whole', async (_name, replaces) => {
    if (replaces) expect((await createPlan(BASIC)).error).toBeNull();
    const calls = await Promise.all(Array.from({ length: 10 }, () => createPlan(HM)));
    const saved = calls.filter((c) => !c.error).map((c) => c.data as number);
    // A loser stored nothing and the app says "not saved, try again": the one-active-plan index refused it.
    const refused = calls.filter((c) => c.error).map((c) => ({ status: c.status, code: c.error?.code }));
    expect(refused).toEqual(refused.map(() => ({ status: 409, code: '23505' })));
    expect(saved.length).toBeGreaterThan(0);

    const plans = await admin.from('plans').select('id, status, input, planned_sessions(count)').eq('user_id', user.id);
    expect(plans.data?.filter((p) => p.status === 'active')).toHaveLength(1);
    const news = plans.data?.filter((p) => p.input.goal === 'HM') ?? [];
    expect(news.map((p) => p.id).sort()).toEqual([...saved].sort());
    expect(news.map((p) => p.planned_sessions[0].count)).toEqual(saved.map(() => 183));
    expect(plans.data).toHaveLength(saved.length + (replaces ? 1 : 0));
    expect((await createPlan(HM)).error).toBeNull(); // the retry of a loser works
  });
});

describe('saveVdot', () => {
  const RESULT = { distance_m: 21097.5, duration_s: 6300, result_date: '2026-12-06', source: 'pace', bad_conditions: false };
  /** The steps of vdotApi `saveVdot`. */
  async function saveVdot() {
    const find = () => user.db.from('results').select('id, vdot_history(id)').match(RESULT).maybeSingle();
    let stored = await find();
    if (stored.error) throw stored.error;
    let resultId = stored.data?.id;
    if (resultId === undefined) {
      const inserted = await user.db.from('results').insert({ user_id: user.id, ...RESULT }).select('id').single();
      if (inserted.error?.code === '23505') {
        stored = await find();
        if (!stored.data) throw stored.error ?? new Error('the result is gone');
        resultId = stored.data.id;
      } else if (inserted.error) throw inserted.error;
      else resultId = inserted.data.id;
    }
    if (stored.data?.vdot_history.length) return;
    const entry = await user.db.from('vdot_history').insert({ user_id: user.id, vdot: 43.3, result_id: resultId, applied_on: '2026-12-21' });
    if (entry.error && entry.error.code !== '23505') throw entry.error;
  }
  const stored = async () => ({ results: await count('results'), entries: await count('vdot_history') });

  it('the same result saved again counts once', async () => {
    await saveVdot();
    await saveVdot();
    expect(await stored()).toEqual({ results: 1, entries: 1 });
  });

  it('the same first result saved twice at once counts once', async () => {
    await Promise.all([saveVdot(), saveVdot()]);
    expect(await stored()).toEqual({ results: 1, entries: 1 });
  });
});

describe('delete-account', () => {
  const TABLES = ['results', 'vdot_history', 'plans', 'planned_sessions', 'run_logs', 'profiles'];
  const rowCounts = async () => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await count(t)] as const)));
  const none = Object.fromEntries(TABLES.map((t) => [t, 0]));
  const deleteAccount = () => fetch(`${env.API_URL}/functions/v1/delete-account`, { method: 'POST', headers: { Authorization: `Bearer ${user.token}` } });

  /** At least one row in every table. */
  async function fill() {
    const result = await user.db.from('results').insert({ user_id: user.id, distance_m: 5000, duration_s: 1157, result_date: '2026-12-01', source: 'pace' }).select('id').single();
    const writes = [
      result,
      await user.db.from('vdot_history').insert({ user_id: user.id, vdot: 52, result_id: result.data?.id }),
      await user.db.from('profiles').upsert({ user_id: user.id, display_name: 'QA' }, { onConflict: 'user_id' }),
      await createPlan(HM),
    ];
    expect(writes.map((w) => w.error)).toEqual(writes.map(() => null));
    expect(await addRuns(user.id, manyRuns(10))).toEqual(OK);
    expect(Object.values(await rowCounts())).not.toContain(0);
  }

  it('twice at once: no row stays, and both calls can tell the account is gone', async () => {
    await fill();
    const calls = await Promise.all([deleteAccount(), deleteAccount()]);
    expect(await rowCounts()).toEqual(none);
    const statuses = calls.map((c) => c.status);
    expect(statuses).toContain(204);
    // After any other answer the app asks who it is; this code means "gone" (auth.ts deleteAccount).
    const who = await user.db.auth.getUser(user.token);
    expect(who.error?.code).toBe('user_not_found');
  });

  it('during running uploads: no row stays, and a later upload is refused', async () => {
    await fill();
    const uploads = Array.from({ length: 6 }, () => addRuns(user.id, manyRuns(1000)));
    const res = await deleteAccount();
    const answers = await Promise.all(uploads);
    expect(res.status).toBe(204);
    const refused = answers.filter((a) => !a.ok); // the others were stored before the deletion
    expect(await addRuns(user.id, manyRuns(1))).toEqual({ ok: false, error: 'failed' });
    expect(phone.codes).toEqual([...refused, 'the last one'].map(() => '23503'));
    expect(await rowCounts()).toEqual(none);
  });
});
