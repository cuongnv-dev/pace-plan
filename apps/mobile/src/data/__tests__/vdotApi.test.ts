import { fakeQuery } from '@/auth/__mocks__/supabase';
import { supabase } from '@/auth/supabase';

import type { VdotEntry } from '../planApi';
import { correctVdot, removeVdot, saveVdot } from '../vdotApi';

const db = jest.mocked(supabase);
const result = { distanceM: 5000, durationS: 1157, date: '2026-12-01' };
const NETWORK = { data: null, error: { message: 'FetchError: Network request failed', code: '' }, status: 0 };
const entry: VdotEntry = { id: 3, vdot: 50, appliedOn: '2026-12-10', result: { ...result, id: 7, badConditions: false } };

beforeEach(() => jest.clearAllMocks());

describe('saveVdot', () => {
  const args = { userId: 'u1', result, badConditions: true, vdot: 52 };

  it('inserts the result, then the entry that points at it', async () => {
    const results = fakeQuery({ data: { id: 7 } });
    const vdots = fakeQuery({});
    db.from.mockImplementation(((t: string) => (t === 'results' ? results : vdots)) as never);
    expect(await saveVdot(args)).toEqual({ ok: true });
    expect(results.calls[0]).toEqual([
      'insert',
      [{ user_id: 'u1', distance_m: 5000, duration_s: 1157, result_date: '2026-12-01', source: 'pace', bad_conditions: true }],
    ]);
    expect(vdots.calls[0]).toEqual(['insert', [{ user_id: 'u1', vdot: 52, result_id: 7 }]]);
  });

  it('leaves bad_conditions to its default when not ticked', async () => {
    const results = fakeQuery({ data: { id: 7 } });
    db.from.mockImplementation(((t: string) => (t === 'results' ? results : fakeQuery({}))) as never);
    await saveVdot({ ...args, badConditions: false });
    expect(results.calls[0][1][0]).not.toHaveProperty('bad_conditions');
  });

  it('a failed entry insert gives the id of the saved result', async () => {
    db.from.mockImplementation(((t: string) => fakeQuery(t === 'results' ? { data: { id: 7 } } : NETWORK)) as never);
    expect(await saveVdot(args)).toEqual({ ok: false, error: 'network', resultId: 7 });
  });

  it('with the id, only the entry is inserted (Review Focus 3)', async () => {
    const stored = fakeQuery({ data: [] });
    const vdots = fakeQuery({});
    db.from.mockReturnValueOnce(stored as never).mockReturnValueOnce(vdots as never);
    expect(await saveVdot({ ...args, resultId: 7 })).toEqual({ ok: true });
    expect(db.from.mock.calls).toEqual([['vdot_history'], ['vdot_history']]);
    expect(stored.calls).toContainEqual(['eq', ['result_id', 7]]);
    expect(vdots.calls[0]).toEqual(['insert', [{ user_id: 'u1', vdot: 52, result_id: 7 }]]);
  });

  it('a retry after a lost answer finds the entry already stored and adds no second one', async () => {
    const stored = fakeQuery({ data: [{ id: 3 }] });
    db.from.mockReturnValue(stored as never);
    expect(await saveVdot({ ...args, resultId: 7 })).toEqual({ ok: true });
    expect(stored.calls.map(([method]) => method)).not.toContain('insert');
  });

  it('a retry that cannot look for the entry inserts nothing and keeps the id', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await saveVdot({ ...args, resultId: 7 })).toEqual({ ok: false, error: 'network', resultId: 7 });
    expect(db.from).toHaveBeenCalledTimes(1);
  });

  it('a failed result insert has no id', async () => {
    db.from.mockReturnValue(fakeQuery({ error: { message: 'denied', code: '42501' }, status: 403 }) as never);
    expect(await saveVdot(args)).toEqual({ ok: false, error: 'failed' });
  });
});

describe('correctVdot', () => {
  const next = { result: { distanceM: 10000, durationS: 2400, date: '2026-12-09' }, badConditions: false, vdot: 50.4 };

  it('updates the VDOT, then the result, and never applied_at nor inserts', async () => {
    const results = fakeQuery({});
    const vdots = fakeQuery({ data: [{ id: 3 }] });
    db.from.mockImplementation(((t: string) => (t === 'results' ? results : vdots)) as never);
    expect(await correctVdot(entry, next)).toEqual({ ok: true });
    expect(db.from.mock.calls).toEqual([['vdot_history'], ['results']]);
    expect(results.calls).toEqual([
      ['update', [{ distance_m: 10000, duration_s: 2400, result_date: '2026-12-09', bad_conditions: false }]],
      ['eq', ['id', 7]],
    ]);
    expect(vdots.calls).toEqual([['update', [{ vdot: 50.4 }]], ['eq', ['id', 3]], ['select', ['id']]]);
  });

  it('an entry that is gone is a failure, though PostgREST reports no error', async () => {
    db.from.mockImplementation(((t: string) => fakeQuery(t === 'results' ? {} : { data: [] })) as never);
    expect(await correctVdot(entry, next)).toEqual({ ok: false, error: 'failed' });
  });

  it('status 0 is a network error and the result is not touched', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await correctVdot(entry, next)).toEqual({ ok: false, error: 'network' });
    expect(db.from.mock.calls).toEqual([['vdot_history']]);
  });
});

describe('removeVdot', () => {
  it('deletes the entry before its result', async () => {
    const order: string[] = [];
    db.from.mockImplementation(((t: string) => {
      order.push(t);
      return fakeQuery({});
    }) as never);
    expect(await removeVdot(entry)).toEqual({ ok: true });
    expect(order).toEqual(['vdot_history', 'results']);
  });

  it('is done once the entry is gone, even if its result stays', async () => {
    db.from.mockImplementation(((t: string) => fakeQuery(t === 'results' ? NETWORK : {})) as never);
    expect(await removeVdot(entry)).toEqual({ ok: true });
    expect(db.from.mock.calls).toEqual([['vdot_history'], ['results']]);
  });

  it('status 0 is a network error', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await removeVdot(entry)).toEqual({ ok: false, error: 'network' });
  });
});
