import { generatePlan, type PlanInput } from '@paceplan/core';

import { fakeQuery } from '@/auth/__mocks__/supabase';
import { supabase } from '@/auth/supabase';
import { reportFailure } from '@/monitoring/errors';

import { loadPlanData, savePlan, saveProfile } from '../planApi';
import { toPlanRows } from '../planRows.logic';

jest.mock('@/monitoring/errors', () => ({ reportFailure: jest.fn() }));

const db = jest.mocked(supabase);
const input: PlanInput = {
  goal: 'HM',
  today: '2026-12-14',
  raceDate: '2027-03-14', // 90 days: plans start at 12 weeks
  goalTimeS: 6300,
  runsPerWeek: 4,
  longRunDay: 6,
  currentKmPerWeek: 30,
  longestRunKm: 10,
  vdot: 52,
};
const plan = generatePlan(input);
const result = { distanceM: 5000, durationS: 1157, date: '2026-12-01' };
const NETWORK = {
  data: null,
  error: { message: 'FetchError: Network request failed', code: '' },
  status: 0,
};

beforeEach(() => jest.clearAllMocks());

describe('savePlan', () => {
  it('with a first result, saves the result, then its VDOT, then the plan (D4d)', async () => {
    const order: string[] = [];
    db.from.mockImplementation(((table: string) => {
      order.push(table);
      return fakeQuery(table === 'results' && order.length === 2 ? { data: { id: 7 } } : {});
    }) as never);
    db.rpc.mockImplementation((() => {
      order.push('rpc');
      return fakeQuery({ data: 99 });
    }) as never);

    expect(await savePlan({ userId: 'u1', input, plan, firstResult: result })).toEqual({ ok: true, planId: 99 });
    expect(order).toEqual(['results', 'results', 'vdot_history', 'rpc'] /* looked up, then stored */);
    expect(db.rpc).toHaveBeenCalledWith('create_plan', {
      p_input: input,
      ...toPlanRows(plan),
      p_disclaimer_accepted: true,
    });
  });

  it('without a first result, only calls create_plan', async () => {
    db.rpc.mockReturnValue(fakeQuery({ data: 99 }) as never);
    expect(await savePlan({ userId: 'u1', input, plan, firstResult: null })).toEqual({ ok: true, planId: 99 });
    expect(db.from).not.toHaveBeenCalled();
  });

  it('create_plan failing for lack of network is a network error (Review Focus 3)', async () => {
    db.rpc.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await savePlan({ userId: 'u1', input, plan, firstResult: null })).toEqual({
      ok: false,
      error: 'network',
      firstResultSaved: false,
    });
  });

  it('a refused write is failed, and nothing after it runs', async () => {
    db.from.mockReturnValue(
      fakeQuery({
        error: { message: 'denied', code: '42501' },
        status: 403,
      }) as never,
    );
    expect(await savePlan({ userId: 'u1', input, plan, firstResult: result })).toEqual({
      ok: false,
      error: 'failed',
      firstResultSaved: false,
    });
    expect(db.from).toHaveBeenCalledTimes(1);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('reports a refused write once, with its status and code and nothing else', async () => {
    db.rpc.mockReturnValue(
      fakeQuery({ error: { message: 'bad row (5000, 1157)', details: 'distance 5000', hint: 'x', code: '23514' }, status: 400 }) as never,
    );
    await savePlan({ userId: 'u1', input, plan, firstResult: null });
    expect(reportFailure).toHaveBeenCalledTimes(1);
    expect(reportFailure).toHaveBeenCalledWith('data', { status: 400, code: '23514' });
  });

  it('does not report a missing network (status 0)', async () => {
    db.rpc.mockReturnValue(fakeQuery(NETWORK) as never);
    await savePlan({ userId: 'u1', input, plan, firstResult: null });
    expect(reportFailure).not.toHaveBeenCalled();
  });

  it('create_plan failing after the result and VDOT were stored says so (Review Focus 4)', async () => {
    db.from.mockImplementation(((t: string) => fakeQuery(t === 'results' ? { data: { id: 7, vdot_history: [] } } : {})) as never);
    db.rpc.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await savePlan({ userId: 'u1', input, plan, firstResult: result })).toEqual({
      ok: false,
      error: 'network',
      firstResultSaved: true,
    });
  });

  it('the VDOT insert failing leaves firstResultSaved false, and no plan is made', async () => {
    db.from.mockImplementation(((t: string) => fakeQuery(t === 'results' ? { data: { id: 7, vdot_history: [] } } : NETWORK)) as never);
    expect(await savePlan({ userId: 'u1', input, plan, firstResult: result })).toEqual({
      ok: false,
      error: 'network',
      firstResultSaved: false,
    });
    expect(db.rpc).not.toHaveBeenCalled();
  });

  describe('when an earlier try lost its answer', () => {
    /** As jsonb gives it back: the keys in another order. */
    const stored = (over: Partial<PlanInput> = {}) => Object.fromEntries(Object.entries({ ...input, ...over }).reverse());

    it('a plan it stored is not created a second time', async () => {
      const plans = fakeQuery({ data: { id: 5, input: stored() } });
      db.from.mockReturnValue(plans as never);
      expect(await savePlan({ userId: 'u1', input, plan, firstResult: null, planTried: true })).toEqual({ ok: true, planId: 5 });
      expect(db.from.mock.calls).toEqual([['plans']]);
      expect(plans.calls).toContainEqual(['eq', ['status', 'active']]);
      expect(db.rpc).not.toHaveBeenCalled();
    });

    it.each([
      ['no plan', null],
      ['another plan', { id: 5, input: stored({ goalTimeS: 6600 }) }],
    ])('%s is active: it is created', async (_name, data) => {
      db.from.mockReturnValue(fakeQuery({ data }) as never);
      db.rpc.mockReturnValue(fakeQuery({ data: 99 }) as never);
      expect(await savePlan({ userId: 'u1', input, plan, firstResult: null, planTried: true })).toEqual({ ok: true, planId: 99 });
    });

    it('not known: it stops there', async () => {
      db.from.mockReturnValue(fakeQuery(NETWORK) as never);
      expect(await savePlan({ userId: 'u1', input, plan, firstResult: null, planTried: true })).toEqual({ ok: false, error: 'network', firstResultSaved: false });
      expect(db.rpc).not.toHaveBeenCalled();
    });
  });
});

describe('loadPlanData', () => {
  const profileRow = { display_name: 'An', birth_year: 1990, sex: 'female', weight_kg: 58.5, height_cm: 165 };
  const profile = { displayName: 'An', birthYear: 1990, sex: 'female', weightKg: 58.5, heightCm: 165 };

  it('with no rows, has no VDOT and no plan', async () => {
    db.from.mockImplementation((() => fakeQuery({ data: null })) as never);
    expect(await loadPlanData()).toEqual({
      ok: true,
      data: { vdot: null, vdotHistory: [], runs: [], tiedByApp: [], pastRaces: {}, active: null, profile: null },
    });
  });

  it('maps VDOT entries with and without a result, newest first, to the runner\'s local day (Review Focus 5)', async () => {
    const vdots = fakeQuery({
      data: [
        // Confirmed on the evening of the 16th in New York, already the 17th here: the stored day counts.
        { id: 3, vdot: 53, applied_at: '2026-12-17T03:00:00Z', applied_on: '2026-12-16', results: null },
        // Written by an app that did not store the day.
        { id: 2, vdot: 52, applied_at: '2026-12-16T18:30:00Z', applied_on: null, results: { id: 9, distance_m: 10000, duration_s: 2400, result_date: '2026-12-10', bad_conditions: true } },
        { id: 1, vdot: 50, applied_at: '2026-11-01T03:00:00Z', applied_on: null, results: null },
      ],
    });
    db.from.mockImplementation(((t: string) => (t === 'vdot_history' ? vdots : fakeQuery({ data: null }))) as never);
    expect(await loadPlanData()).toEqual({
      ok: true,
      data: {
        vdot: 53,
        vdotHistory: [
          { id: 3, vdot: 53, appliedOn: '2026-12-16', result: null },
          { id: 2, vdot: 52, appliedOn: '2026-12-17', result: { id: 9, distanceM: 10000, durationS: 2400, date: '2026-12-10', badConditions: true } },
          { id: 1, vdot: 50, appliedOn: '2026-11-01', result: null },
        ],
        runs: [],
        tiedByApp: [],
        pastRaces: {},
        active: null,
        profile: null,
      },
    });
    expect(vdots.calls).toContainEqual(['select', ['id, vdot, applied_at, applied_on, results(id, distance_m, duration_s, result_date, bad_conditions)']]);
  });

  it('reads the VDOT history, the active plan with its sessions, and the profile; the only run of a session day is tied to it', async () => {
    const rows = toPlanRows(plan);
    const vdots = fakeQuery({ data: [{ id: 1, vdot: 52, applied_at: '2026-12-10T05:00:00Z', results: null }] });
    const plans = fakeQuery({
      data: {
        id: 5,
        input,
        weeks: rows.p_weeks,
        peak_km: rows.p_peak_km,
        max_long_run_km: rows.p_max_long_run_km,
      },
    });
    const sessions = fakeQuery({ data: rows.p_sessions.map((r, i) => ({ ...r, id: 100 + i })) });
    const runRows = fakeQuery({
      data: [{ health_uuid: 'a', started_at: '2026-12-15T07:00:00+00:00', run_date: rows.p_sessions[0].session_date, distance_m: 8000, duration_s: 2700, ended_at: null, avg_hr: 150, session_id: null, free_run: false }],
    });
    const profiles = fakeQuery({ data: profileRow });
    const races = fakeQuery({ data: [{ id: 100 + rows.p_sessions.length - 1, session_date: input.raceDate, plans: { today: input.today } }] });
    const asked = [sessions, races];
    db.from.mockImplementation(((t: string) => (t === 'planned_sessions' ? asked.shift() : { vdot_history: vdots, plans, run_logs: runRows, profiles }[t])) as never);

    const sessionIds = Object.fromEntries(rows.p_sessions.map((r, i) => [r.session_date, 100 + i]));
    expect(await loadPlanData()).toEqual({
      ok: true,
      data: {
        vdot: 52,
        vdotHistory: [{ id: 1, vdot: 52, appliedOn: '2026-12-10', result: null }],
        runs: [{ uuid: 'a', startedAt: '2026-12-15T07:00:00.000Z', date: rows.p_sessions[0].session_date, distanceM: 8000, durationS: 2700, endedAt: null, avgHr: 150, sessionId: 100, freeRun: false }],
        tiedByApp: ['a'],
        pastRaces: {},
        active: { id: 5, input, plan, sessionIds },
        profile,
      },
    });
    expect(runRows.calls).toContainEqual(['gte', ['run_date', '2026-12-14']]);
    expect(races.calls).toContainEqual(['eq', ['kind', 'race']]);
    expect(runRows.calls).toContainEqual(['order', ['started_at', { ascending: true }]]);
    expect(sessions.calls).toContainEqual(['select', ['id, week_index, session_date, kind, steps']]);
    expect(vdots.calls.filter(([m]) => m === 'order')).toEqual([
      ['order', ['applied_at', { ascending: false }]],
      ['order', ['id', { ascending: false }]],
    ]);
    expect(plans.calls).toContainEqual(['eq', ['status', 'active']]);
    expect(sessions.calls).toContainEqual(['eq', ['plan_id', 5]]);
  });

  it('a plan made in the middle of a week: the runs from its Monday on are loaded (B48)', async () => {
    const midweek = { ...input, today: '2026-12-17' };
    const rows = toPlanRows(generatePlan(midweek));
    const runRows = fakeQuery({ data: [] });
    db.from.mockImplementation(((t: string) =>
      ({ plans: fakeQuery({ data: { id: 5, input: midweek, weeks: rows.p_weeks, peak_km: 1, max_long_run_km: 1 } }), run_logs: runRows })[t] ?? fakeQuery({ data: [] })) as never);
    await loadPlanData();
    expect(runRows.calls).toContainEqual(['gte', ['run_date', '2026-12-14']]);
  });

  it('the race of the plan before this one: its only run stays with it, not with the first session of the new plan (B44)', async () => {
    const rows = toPlanRows(plan);
    const day = rows.p_sessions[0].session_date;
    const sessions = [
      fakeQuery({ data: rows.p_sessions.map((r, i) => ({ ...r, id: 100 + i })) }),
      fakeQuery({ data: [{ id: 9, session_date: day, plans: { today: '2026-08-01' } }, { id: 199, session_date: input.raceDate, plans: { today: day } }] }),
    ];
    const runRows = fakeQuery({ data: [{ health_uuid: 'a', started_at: `${day}T07:00:00+00:00`, run_date: day, distance_m: 21100, duration_s: 6300, ended_at: null, avg_hr: 150, session_id: null, free_run: false }] });
    const plans = fakeQuery({ data: { id: 5, input, weeks: rows.p_weeks, peak_km: 1, max_long_run_km: 1 } });
    db.from.mockImplementation(((t: string) => (t === 'planned_sessions' ? sessions.shift() : ({ plans, run_logs: runRows }[t] ?? fakeQuery({ data: null })))) as never);
    expect(await loadPlanData()).toMatchObject({ ok: true, data: { pastRaces: { [day]: 9 }, runs: [{ uuid: 'a', sessionId: 9 }], tiedByApp: ['a'] } });
  });

  it('asks for the VDOT, the plan and the profile at once, not one after another', async () => {
    db.from.mockImplementation((() => fakeQuery({ data: null })) as never);
    const loading = loadPlanData();
    expect(db.from.mock.calls.map(([table]) => table)).toEqual(['vdot_history', 'plans', 'profiles']);
    await loading;
  });

  it('asks for the sessions and the runs at once too', async () => {
    const rows = toPlanRows(plan);
    const order: string[] = [];
    db.from.mockImplementation(((t: string) => {
      order.push(`ask ${t}`);
      const data = { plans: { id: 5, input, weeks: rows.p_weeks, peak_km: rows.p_peak_km, max_long_run_km: rows.p_max_long_run_km }, planned_sessions: [] }[t] ?? null;
      const q = fakeQuery({ data }) as unknown as { then: (...a: unknown[]) => unknown };
      const then = q.then;
      q.then = (...a) => {
        order.push(`wait ${t}`);
        return then(...a);
      };
      return q;
    }) as never);
    await loadPlanData();
    const [sessions, runs] = ['ask planned_sessions', 'ask run_logs'].map((x) => order.indexOf(x));
    expect(runs).toBe(sessions + 1);
  });

  it('reads the profile without an active plan, and no runs', async () => {
    db.from.mockImplementation(((t: string) => fakeQuery({ data: t === 'profiles' ? profileRow : null })) as never);
    expect(await loadPlanData()).toEqual({ ok: true, data: { vdot: null, vdotHistory: [], runs: [], tiedByApp: [], pastRaces: {}, active: null, profile } });
    expect(db.from).not.toHaveBeenCalledWith('run_logs');
  });

  it('a failed run read fails the load', async () => {
    const rows = toPlanRows(plan);
    db.from.mockImplementation(((t: string) => {
      if (t === 'plans') return fakeQuery({ data: { id: 5, input, weeks: rows.p_weeks, peak_km: rows.p_peak_km, max_long_run_km: rows.p_max_long_run_km } });
      if (t === 'planned_sessions') return fakeQuery({ data: rows.p_sessions.map((r, i) => ({ ...r, id: i })) });
      return fakeQuery(t === 'run_logs' ? NETWORK : { data: null });
    }) as never);
    expect(await loadPlanData()).toEqual({ ok: false, error: 'network' });
  });

  it('a failed profile read fails the load', async () => {
    db.from.mockImplementation(((t: string) => fakeQuery(t === 'profiles' ? NETWORK : { data: null })) as never);
    expect(await loadPlanData()).toEqual({ ok: false, error: 'network' });
  });

  it('no network is a network error', async () => {
    db.from.mockImplementation((() => fakeQuery(NETWORK)) as never);
    expect(await loadPlanData()).toEqual({ ok: false, error: 'network' });
  });
});

describe('saveProfile', () => {
  const profile = { displayName: 'An', birthYear: 1990, sex: 'female' as const, weightKg: 58.5, heightCm: 165 };

  it('upserts the snake_case columns on user_id', async () => {
    const q = fakeQuery({});
    db.from.mockReturnValue(q as never);
    expect(await saveProfile('u1', profile)).toEqual({ ok: true });
    expect(db.from).toHaveBeenCalledWith('profiles');
    expect(q.calls[0]).toEqual([
      'upsert',
      [
        { user_id: 'u1', display_name: 'An', birth_year: 1990, sex: 'female', weight_kg: 58.5, height_cm: 165 },
        { onConflict: 'user_id' },
      ],
    ]);
  });

  it('sends only the fields it is given, an emptied one as null, and nothing at all without one', async () => {
    const q = fakeQuery({});
    db.from.mockReturnValue(q as never);
    expect(await saveProfile('u1', { weightKg: 60, displayName: null })).toEqual({ ok: true });
    expect(q.calls[0][1][0]).toEqual({ user_id: 'u1', weight_kg: 60, display_name: null });
    expect(Object.keys(q.calls[0][1][0] as object)).toHaveLength(3); // toEqual does not see an undefined column
    db.from.mockClear();
    expect(await saveProfile('u1', {})).toEqual({ ok: true });
    expect(db.from).not.toHaveBeenCalled();
  });

  it('status 0 is a network error, anything else failed', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await saveProfile('u1', profile)).toEqual({ ok: false, error: 'network' });
    db.from.mockReturnValue(fakeQuery({ error: { message: 'denied', code: '42501' }, status: 403 }) as never);
    expect(await saveProfile('u1', profile)).toEqual({ ok: false, error: 'failed' });
  });
});
