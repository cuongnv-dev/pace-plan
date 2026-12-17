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

  /** The answers of `results` in call order (the lookup first), and one for every `vdot_history` call. */
  const answers = (results: Parameters<typeof fakeQuery>[0][], vdots: Parameters<typeof fakeQuery>[0] = {}) => {
    const queries = { results: results.map(fakeQuery), vdots: fakeQuery(vdots) };
    const next = [...queries.results];
    db.from.mockImplementation(((t: string) => (t === 'results' ? next.shift() : queries.vdots)) as never);
    return queries;
  };
  const ROW = { distance_m: 5000, duration_s: 1157, result_date: '2026-12-01', source: 'pace', bad_conditions: true };
  const ENTRY = ['insert', [{ user_id: 'u1', vdot: 52, result_id: 7 }]];

  it('inserts the result, then the entry that points at it', async () => {
    const { results, vdots } = answers([{}, { data: { id: 7 } }]);
    expect(await saveVdot(args)).toEqual({ ok: true });
    expect(results[0].calls).toContainEqual(['match', [ROW]]);
    expect(results[1].calls[0]).toEqual(['insert', [{ user_id: 'u1', ...ROW }]]);
    expect(vdots.calls).toEqual([ENTRY]);
  });

  it('a retry finds the result an earlier try stored, and adds only its entry (Review Focus 3)', async () => {
    const { vdots } = answers([{ data: { id: 7, vdot_history: [] } }]);
    expect(await saveVdot(args)).toEqual({ ok: true });
    expect(db.from.mock.calls).toEqual([['results'], ['vdot_history']]);
    expect(vdots.calls).toEqual([ENTRY]);
  });

  it('a retry after only the last answer was lost writes nothing more', async () => {
    answers([{ data: { id: 7, vdot_history: [{ id: 3 }] } }]);
    expect(await saveVdot(args)).toEqual({ ok: true });
    expect(db.from.mock.calls).toEqual([['results']]);
  });

  it.each<[string, Parameters<typeof answers>, string, number]>([
    ['the lookup', [[NETWORK]], 'network', 1],
    ['the result', [[{}, { error: { message: 'denied', code: '42501' }, status: 403 }]], 'failed', 2],
    ['the entry', [[{}, { data: { id: 7 } }], NETWORK], 'network', 3],
  ])('%s failing stops there', async (_name, given, error, calls) => {
    answers(...given);
    expect(await saveVdot(args)).toEqual({ ok: false, error });
    expect(db.from).toHaveBeenCalledTimes(calls);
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
