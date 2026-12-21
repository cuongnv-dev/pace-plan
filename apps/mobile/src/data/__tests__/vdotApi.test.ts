import { fakeQuery } from '@/auth/__mocks__/supabase';
import { supabase } from '@/auth/supabase';

import type { VdotEntry } from '../planApi';
import { correctVdot, removeVdot, saveVdot } from '../vdotApi';

const db = jest.mocked(supabase);
const result = { distanceM: 5000, durationS: 1157, date: '2026-12-01' };
const NETWORK = { data: null, error: { message: 'FetchError: Network request failed', code: '' }, status: 0 };
const entry: VdotEntry = { id: 3, vdot: 50, appliedOn: '2026-12-10', result: { ...result, id: 7, badConditions: false } };

const REPEATED = { error: { message: 'duplicate key', code: '23505' }, status: 409 };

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
  const ENTRY = ['insert', [{ user_id: 'u1', vdot: 52, result_id: 7, applied_on: '2026-12-17' }]];
  beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-16T18:30:00Z') })); // already the 17th for the runner (+07)
  afterEach(() => jest.useRealTimers());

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

  it('another request stored the result since the lookup: it is read again, and gets its entry if it has none', async () => {
    const { vdots } = answers([{}, REPEATED, { data: { id: 7, vdot_history: [] } }]);
    expect(await saveVdot(args)).toEqual({ ok: true });
    expect(vdots.calls).toEqual([ENTRY]);
  });

  it('another request stored the result and its entry since the lookup: nothing more is written', async () => {
    answers([{}, REPEATED, { data: { id: 7, vdot_history: [{ id: 3 }] } }]);
    expect(await saveVdot(args)).toEqual({ ok: true });
    expect(db.from.mock.calls).toEqual([['results'], ['results'], ['results']]);
  });

  it('another request stored the entry of this result first: that is a saved result', async () => {
    answers([{ data: { id: 7, vdot_history: [] } }], REPEATED);
    expect(await saveVdot(args)).toEqual({ ok: true });
  });

  it.each<[string, Parameters<typeof answers>, string, number]>([
    ['the lookup', [[NETWORK]], 'network', 1],
    ['the result', [[{}, { error: { message: 'denied', code: '42501' }, status: 403 }]], 'failed', 2],
    ['the second lookup', [[{}, REPEATED, NETWORK]], 'network', 3],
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
    const results = fakeQuery({ data: [{ id: 7 }] });
    const vdots = fakeQuery({ data: [{ id: 3 }] });
    db.from.mockImplementation(((t: string) => (t === 'results' ? results : vdots)) as never);
    expect(await correctVdot(entry, next)).toEqual({ ok: true });
    expect(db.from.mock.calls).toEqual([['vdot_history'], ['results']]);
    expect(results.calls).toEqual([
      ['update', [{ distance_m: 10000, duration_s: 2400, result_date: '2026-12-09', bad_conditions: false }]],
      ['eq', ['id', 7]],
      ['select', ['id']],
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

/** Answers the requests in order, and gives each back as `table.method` with its query. */
const inOrder = (...given: Parameters<typeof fakeQuery>[0][]) => {
  const sent: [string, ReturnType<typeof fakeQuery>][] = [];
  db.from.mockImplementation(((t: string) => {
    const q = fakeQuery(given[sent.length]);
    sent.push([t, q]);
    return q;
  }) as never);
  return { sent, names: () => sent.map(([t, q]) => `${t}.${q.calls[0][0]}`) };
};

describe('correctVdot to a result that is stored already', () => {
  const next = { result: { distanceM: 10000, durationS: 2400, date: '2026-12-09' }, badConditions: false, vdot: 50.4 };
  const VDOT = { data: [{ id: 3 }] };

  it('points the entry to that result and deletes the one it left', async () => {
    const { sent, names } = inOrder(VDOT, REPEATED, { data: { id: 9, vdot_history: [] } }, {}, { data: [] }, {});
    expect(await correctVdot(entry, next)).toEqual({ ok: true });
    expect(names()).toEqual(['vdot_history.update', 'results.update', 'results.select', 'vdot_history.update', 'vdot_history.select', 'results.delete']);
    expect(sent[2][1].calls).toContainEqual(['match', [{ distance_m: 10000, duration_s: 2400, result_date: '2026-12-09', source: 'pace', bad_conditions: false }]]);
    expect(sent[3][1].calls).toEqual([['update', [{ result_id: 9 }]], ['eq', ['id', 3]]]);
    expect(sent[5][1].calls).toEqual([['delete', []], ['eq', ['id', 7]]]);
  });

  it('keeps the result it left when an entry points to it', async () => {
    const { names } = inOrder(VDOT, REPEATED, { data: { id: 9, vdot_history: [] } }, {}, { data: [{ id: 4 }] });
    expect(await correctVdot(entry, next)).toEqual({ ok: true });
    expect(names()).not.toContain('results.delete');
  });

  it('removes the entry when another one counts that result, which first takes the VDOT the runner confirmed', async () => {
    const { sent, names } = inOrder(VDOT, REPEATED, { data: { id: 9, vdot_history: [{ id: 4 }] } }, {}, {}, { data: [] }, {});
    expect(await correctVdot(entry, next)).toEqual({ ok: true });
    expect(names()).toEqual(['vdot_history.update', 'results.update', 'results.select', 'vdot_history.update', 'vdot_history.delete', 'vdot_history.select', 'results.delete']);
    expect(sent[3][1].calls).toEqual([['update', [{ vdot: 50.4 }]], ['eq', ['id', 4]]]); // it had a VDOT of its own
    expect(sent[4][1].calls).toContainEqual(['eq', ['id', 3]]);
    expect(sent[6][1].calls).toContainEqual(['eq', ['id', 7]]);
  });

  it('keeps the entry when the other one cannot take its VDOT', async () => {
    const { names } = inOrder(VDOT, REPEATED, { data: { id: 9, vdot_history: [{ id: 4 }] } }, NETWORK);
    expect(await correctVdot(entry, next)).toEqual({ ok: false, error: 'network', partSaved: true });
    expect(names()).not.toContain('vdot_history.delete');
  });

  it('a second write that fails says that the VDOT is stored', async () => {
    inOrder(VDOT, NETWORK);
    expect(await correctVdot(entry, next)).toEqual({ ok: false, error: 'network', partSaved: true });
  });

  it('another phone made the same correction first: its result is gone, and there is nothing left to do', async () => {
    const { names } = inOrder(VDOT, { data: [] }, { data: { id: 9, vdot_history: [{ id: 3 }] } }, { data: [] }, {});
    expect(await correctVdot(entry, next)).toEqual({ ok: true });
    expect(names()).not.toContain('vdot_history.delete');
  });

  it.each<[string, Parameters<typeof inOrder>, string]>([
    ['its result is gone and the new one is stored nowhere', [VDOT, { data: [] }, {}], 'failed'],
    ['the lookup has no network', [VDOT, REPEATED, NETWORK], 'network'],
    ['the entry cannot be moved', [VDOT, REPEATED, { data: { id: 9, vdot_history: [] } }, NETWORK], 'network'],
  ])('%s: not saved but for the VDOT, and nothing is deleted', async (_name, given, error) => {
    const { names } = inOrder(...given);
    expect(await correctVdot(entry, next)).toEqual({ ok: false, error, partSaved: true });
    expect(names().filter((n) => n.endsWith('.delete'))).toEqual([]);
  });
});

describe('removeVdot', () => {
  it('deletes the entry before its result', async () => {
    const { names } = inOrder({}, { data: [] }, {});
    expect(await removeVdot(entry)).toEqual({ ok: true });
    expect(names()).toEqual(['vdot_history.delete', 'vdot_history.select', 'results.delete']);
  });

  it.each([
    ['another entry points to it', { data: [{ id: 4 }] }],
    ['nobody can tell', NETWORK],
  ])('keeps the result when %s', async (_name, used) => {
    const { names } = inOrder({}, used);
    expect(await removeVdot(entry)).toEqual({ ok: true });
    expect(names()).toEqual(['vdot_history.delete', 'vdot_history.select']);
  });

  it('is done once the entry is gone, even if its result stays', async () => {
    const { names } = inOrder({}, { data: [] }, NETWORK);
    expect(await removeVdot(entry)).toEqual({ ok: true });
    expect(names().at(-1)).toBe('results.delete');
  });

  it('status 0 is a network error', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await removeVdot(entry)).toEqual({ ok: false, error: 'network' });
  });
});

describe('saveVdot after a try without an answer', () => {
  const wrong = { result: { distanceM: 10000, durationS: 2400, date: '2026-12-09' }, badConditions: false };
  const args = { userId: 'u1', result, badConditions: false, vdot: 52 };
  const SAVE = ['results.select', 'results.insert', 'vdot_history.insert'];

  it('removes what that try stored, then saves the corrected result (A67, B19)', async () => {
    const { sent, names } = inOrder({ data: { id: 9, vdot_history: [{ id: 4 }] } }, {}, { data: [] }, {}, {}, { data: { id: 7 } }, {});
    expect(await saveVdot({ ...args, tried: [wrong] })).toEqual({ ok: true });
    expect(names()).toEqual(['results.select', 'vdot_history.delete', 'vdot_history.select', 'results.delete', ...SAVE]);
    expect(sent[0][1].calls).toContainEqual(['match', [{ distance_m: 10000, duration_s: 2400, result_date: '2026-12-09', source: 'pace', bad_conditions: false }]]);
    expect(sent[1][1].calls).toContainEqual(['eq', ['id', 4]]);
    expect(sent[3][1].calls).toContainEqual(['eq', ['id', 9]]);
  });

  it('that try stored the result only: the result goes', async () => {
    const { names } = inOrder({ data: { id: 9, vdot_history: [] } }, { data: [] }, {}, {}, { data: { id: 7 } }, {});
    expect(await saveVdot({ ...args, tried: [wrong] })).toEqual({ ok: true });
    expect(names()).toEqual(['results.select', 'vdot_history.select', 'results.delete', ...SAVE]);
  });

  it('that try stored nothing, or it is the same result: nothing is removed', async () => {
    const first = inOrder({}, {}, { data: { id: 7 } }, {});
    expect(await saveVdot({ ...args, tried: [wrong, { result, badConditions: false }] })).toEqual({ ok: true });
    expect(first.names()).toEqual(['results.select', ...SAVE]);
  });

  it.each([
    ['looked up', [NETWORK]],
    ['removed', [{ data: { id: 9, vdot_history: [{ id: 4 }] } }, NETWORK]],
  ])('it cannot be %s: nothing is saved, or both would count', async (_name, given) => {
    const { names } = inOrder(...given);
    expect(await saveVdot({ ...args, tried: [wrong] })).toEqual({ ok: false, error: 'network' });
    expect(names()).not.toContain('results.insert');
  });
});
