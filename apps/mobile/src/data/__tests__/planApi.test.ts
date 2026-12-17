import { generatePlan, type PlanInput } from '@paceplan/core';

import { fakeQuery } from '@/auth/__mocks__/supabase';
import { supabase } from '@/auth/supabase';

import { loadPlanData, savePlan, saveProfile } from '../planApi';
import { toPlanRows } from '../planRows.logic';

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
    const results = fakeQuery({ data: { id: 7 } });
    const vdots = fakeQuery({});
    db.from.mockImplementation(((table: string) => {
      order.push(table);
      return table === 'results' ? results : vdots;
    }) as never);
    db.rpc.mockImplementation((() => {
      order.push('rpc');
      return fakeQuery({ data: 99 });
    }) as never);

    expect(await savePlan({ userId: 'u1', input, plan, firstResult: result })).toEqual({ ok: true, planId: 99 });
    expect(order).toEqual(['results', 'vdot_history', 'rpc']);
    expect(results.calls[0]).toEqual([
      'insert',
      [
        {
          user_id: 'u1',
          distance_m: 5000,
          duration_s: 1157,
          result_date: '2026-12-01',
          source: 'pace',
        },
      ],
    ]);
    expect(vdots.calls[0]).toEqual(['insert', [{ user_id: 'u1', vdot: 52, result_id: 7 }]]);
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

  it('create_plan failing after the result and VDOT were stored says so (Review Focus 4)', async () => {
    db.from.mockImplementation(((t: string) => fakeQuery(t === 'results' ? { data: { id: 7 } } : {})) as never);
    db.rpc.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await savePlan({ userId: 'u1', input, plan, firstResult: result })).toEqual({
      ok: false,
      error: 'network',
      firstResultSaved: true,
    });
  });

  it('the VDOT insert failing leaves firstResultSaved false and gives the id of the saved result', async () => {
    db.from.mockImplementation(((t: string) => fakeQuery(t === 'results' ? { data: { id: 7 } } : NETWORK)) as never);
    expect(await savePlan({ userId: 'u1', input, plan, firstResult: result })).toEqual({
      ok: false,
      error: 'network',
      firstResultSaved: false,
      firstResultId: 7,
    });
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('a retry with that id stores the VDOT for it and adds no second result', async () => {
    const vdots = fakeQuery({});
    db.from.mockReturnValueOnce(fakeQuery({ data: [] }) as never).mockReturnValueOnce(vdots as never);
    db.rpc.mockReturnValue(fakeQuery({ data: 99 }) as never);
    expect(await savePlan({ userId: 'u1', input, plan, firstResult: result, firstResultId: 7 })).toEqual({ ok: true, planId: 99 });
    expect(db.from.mock.calls).toEqual([['vdot_history'], ['vdot_history']]);
    expect(vdots.calls[0]).toEqual(['insert', [{ user_id: 'u1', vdot: 52, result_id: 7 }]]);
  });

  it('a retry whose VDOT insert fails again still gives the id', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await savePlan({ userId: 'u1', input, plan, firstResult: result, firstResultId: 7 })).toMatchObject({ ok: false, firstResultId: 7 });
  });
});

describe('loadPlanData', () => {
  const profileRow = { display_name: 'An', birth_year: 1990, sex: 'female', weight_kg: 58.5, height_cm: 165 };
  const profile = { displayName: 'An', birthYear: 1990, sex: 'female', weightKg: 58.5, heightCm: 165 };

  it('with no rows, has no VDOT and no plan', async () => {
    db.from.mockImplementation((() => fakeQuery({ data: null })) as never);
    expect(await loadPlanData()).toEqual({
      ok: true,
      data: { vdot: null, vdotHistory: [], active: null, profile: null },
    });
  });

  it('maps VDOT entries with and without a result, newest first, to the runner\'s local day (Review Focus 5)', async () => {
    const vdots = fakeQuery({
      data: [
        { id: 2, vdot: 52, applied_at: '2026-12-16T18:30:00Z', results: { id: 9, distance_m: 10000, duration_s: 2400, result_date: '2026-12-10', bad_conditions: true } },
        { id: 1, vdot: 50, applied_at: '2026-11-01T03:00:00Z', results: null },
      ],
    });
    db.from.mockImplementation(((t: string) => (t === 'vdot_history' ? vdots : fakeQuery({ data: null }))) as never);
    expect(await loadPlanData()).toEqual({
      ok: true,
      data: {
        vdot: 52,
        vdotHistory: [
          { id: 2, vdot: 52, appliedOn: '2026-12-17', result: { id: 9, distanceM: 10000, durationS: 2400, date: '2026-12-10', badConditions: true } },
          { id: 1, vdot: 50, appliedOn: '2026-11-01', result: null },
        ],
        active: null,
        profile: null,
      },
    });
    expect(vdots.calls).toContainEqual(['select', ['id, vdot, applied_at, results(id, distance_m, duration_s, result_date, bad_conditions)']]);
  });

  it('reads the VDOT history, the active plan with its sessions, and the profile', async () => {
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
    const sessions = fakeQuery({ data: rows.p_sessions });
    const profiles = fakeQuery({ data: profileRow });
    db.from.mockImplementation(((t: string) => ({ vdot_history: vdots, plans, planned_sessions: sessions, profiles })[t]) as never);

    expect(await loadPlanData()).toEqual({
      ok: true,
      data: { vdot: 52, vdotHistory: [{ id: 1, vdot: 52, appliedOn: '2026-12-10', result: null }], active: { id: 5, input, plan }, profile },
    });
    expect(vdots.calls).toContainEqual(['order', ['applied_at', { ascending: false }]]);
    expect(plans.calls).toContainEqual(['eq', ['status', 'active']]);
    expect(sessions.calls).toContainEqual(['eq', ['plan_id', 5]]);
  });

  it('asks for the VDOT, the plan and the profile at once, not one after another', async () => {
    db.from.mockImplementation((() => fakeQuery({ data: null })) as never);
    const loading = loadPlanData();
    expect(db.from.mock.calls.map(([table]) => table)).toEqual(['vdot_history', 'plans', 'profiles']);
    await loading;
  });

  it('reads the profile without an active plan', async () => {
    db.from.mockImplementation(((t: string) => fakeQuery({ data: t === 'profiles' ? profileRow : null })) as never);
    expect(await loadPlanData()).toEqual({ ok: true, data: { vdot: null, vdotHistory: [], active: null, profile } });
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

  it('status 0 is a network error, anything else failed', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await saveProfile('u1', profile)).toEqual({ ok: false, error: 'network' });
    db.from.mockReturnValue(fakeQuery({ error: { message: 'denied', code: '42501' }, status: 403 }) as never);
    expect(await saveProfile('u1', profile)).toEqual({ ok: false, error: 'failed' });
  });
});
