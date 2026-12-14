import { generatePlan, type PlanInput } from '@paceplan/core';

import { fakeQuery } from '@/auth/__mocks__/supabase';
import { supabase } from '@/auth/supabase';

import { loadPlanData, savePlan } from '../planApi';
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
  canRun5k: true,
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
    expect(await savePlan({ userId: 'u1', input, plan, firstResult: null })).toEqual({ ok: false, error: 'network' });
  });

  it('a refused write is failed, and nothing after it runs', async () => {
    db.from.mockReturnValue(
      fakeQuery({
        error: { message: 'denied', code: '42501' },
        status: 403,
      }) as never,
    );
    expect(await savePlan({ userId: 'u1', input, plan, firstResult: result })).toEqual({ ok: false, error: 'failed' });
    expect(db.from).toHaveBeenCalledTimes(1);
    expect(db.rpc).not.toHaveBeenCalled();
  });
});

describe('loadPlanData', () => {
  it('with no rows, has no VDOT and no plan', async () => {
    db.from.mockImplementation((() => fakeQuery({ data: null })) as never);
    expect(await loadPlanData()).toEqual({
      ok: true,
      data: { vdot: null, active: null },
    });
  });

  it('reads the latest VDOT and the active plan with its sessions', async () => {
    const rows = toPlanRows(plan);
    const vdots = fakeQuery({ data: { vdot: 52 } });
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
    db.from.mockImplementation(((t: string) => ({ vdot_history: vdots, plans, planned_sessions: sessions })[t]) as never);

    expect(await loadPlanData()).toEqual({
      ok: true,
      data: { vdot: 52, active: { id: 5, input, plan } },
    });
    expect(vdots.calls).toContainEqual(['order', ['applied_at', { ascending: false }]]);
    expect(plans.calls).toContainEqual(['eq', ['status', 'active']]);
    expect(sessions.calls).toContainEqual(['eq', ['plan_id', 5]]);
  });

  it('no network is a network error', async () => {
    db.from.mockImplementation((() => fakeQuery(NETWORK)) as never);
    expect(await loadPlanData()).toEqual({ ok: false, error: 'network' });
  });
});
