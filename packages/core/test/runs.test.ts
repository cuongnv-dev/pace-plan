import { describe, expect, it } from 'vitest';
import { chooseRun, keepAnswers, newRuns, matchSingleRuns, weekRunKm, type RunLog, type SyncedRun } from '../src/index';

const run = (over: Partial<RunLog> = {}): RunLog => ({
  uuid: 'a', startedAt: '2027-01-04T23:00:00.000Z', date: '2027-01-05', distanceM: 8000, durationS: 2700, endedAt: null, avgHr: 148, sessionId: null, freeRun: false, ...over,
});
const at = (hhmm: string) => `2027-01-04T${hhmm}:00.000Z`;

const added = (stored: SyncedRun[], incoming: SyncedRun[]) => newRuns(stored, incoming).added;

describe('newRuns', () => {
  it('a stored id is not new', () => expect(added([run()], [run()])).toEqual([]));
  it('a copy of a stored run from another app is not new', () =>
    expect(added([run()], [run({ uuid: 'b', startedAt: at('23:01'), distanceM: 8050 })])).toEqual([]));
  it('of two new copies, the one with a heart rate stays', () => {
    const strava = run({ uuid: 'b', avgHr: null, distanceM: 8100 });
    expect(added([], [strava, run()]).map((r) => r.uuid)).toEqual(['a']);
  });
  it('of two new copies without one, the longer stays', () =>
    expect(added([], [run({ avgHr: null }), run({ uuid: 'b', avgHr: null, distanceM: 8100 })]).map((r) => r.uuid)).toEqual(['b']));
  it('a warm-up that ends as the main run starts is its own run', () =>
    expect(added([], [run({ uuid: 'w', startedAt: at('22:45'), durationS: 900 }), run()])).toHaveLength(2));
  it('exactly half of the shorter run is still two runs', () =>
    expect(added([run()], [run({ uuid: 'b', startedAt: at('23:35'), durationS: 1200 })])).toHaveLength(1));

  // A watch run 23:00–00:10 with 40 minutes of running; another app wrote its last 20 minutes as a run of its own (A78).
  const paused = { durationS: 2400, endedAt: '2027-01-05T00:10:00.000Z' };
  const second = run({ uuid: 'b', startedAt: at('23:50'), durationS: 1200, avgHr: null, distanceM: 4000 });
  it('a run with a long pause lasts until its end: its second half from another app is not new', () => {
    expect(added([run(paused)], [second])).toEqual([]);
    expect(added([], [second, run(paused)]).map((r) => r.uuid)).toEqual(['a']);
    expect(added([run(paused)], [{ ...second, endedAt: '2027-01-05T00:10:00.000Z' }])).toEqual([]);
  });
  it('the pauses of the shorter run count in its length: 20 shared minutes of 60, 20 of them run, are two runs', () => {
    const long = run({ durationS: 5400 }); // 23:00–00:30
    const short = run({ uuid: 'b', startedAt: '2027-01-05T00:10:00.000Z', durationS: 1200, endedAt: '2027-01-05T01:10:00.000Z' });
    expect(added([long], [short])).toEqual([short]);
  });
  it('without an end, as in runs stored before, the run lasts its duration', () =>
    expect(added([run({ ...paused, endedAt: null })], [second])).toHaveLength(1));

  describe('one copy with more than twice the km of the other: the longer one stays (owner 2026-12-21, A107)', () => {
    const long = run({ uuid: 'long', durationS: 3600, avgHr: null, distanceM: 10000 });
    const stub = run({ uuid: 'stub', durationS: 1080, distanceM: 3000 });
    const half = run({ uuid: 'half', durationS: 1800, distanceM: 5000 });
    const ids = (r: ReturnType<typeof newRuns>) => ({ added: r.added.map((x) => x.uuid), replaced: r.replaced.map((x) => x.uuid) });

    it('of two new copies, also when only the short one has a heart rate', () => {
      expect(ids(newRuns([], [stub, long]))).toEqual({ added: ['long'], replaced: [] });
      expect(ids(newRuns([], [long, stub]))).toEqual({ added: ['long'], replaced: [] });
    });
    it('a stored short one is replaced; a stored long one is not', () => {
      expect(ids(newRuns([stub], [long]))).toEqual({ added: ['long'], replaced: ['stub'] });
      expect(ids(newRuns([long], [stub]))).toEqual({ added: [], replaced: [] });
    });
    it('exactly twice the km: as before, the stored one, then the one with a heart rate', () => {
      expect(ids(newRuns([half], [long]))).toEqual({ added: [], replaced: [] });
      expect(ids(newRuns([], [long, half]))).toEqual({ added: ['half'], replaced: [] });
    });
    it('the km count, not the time: a copy that lasted longer never takes the place of a whole run', () => {
      const whole = run({ uuid: 'whole', durationS: 3000, distanceM: 10000, sessionId: 7 });
      const end = '2027-01-05T01:00:00.000Z'; // 120 minutes after the start
      const paused = run({ uuid: 'other', durationS: 1080, distanceM: 3000, endedAt: end });
      const forgotten = run({ uuid: 'other', durationS: 7200, distanceM: 10100, endedAt: end, avgHr: null });
      for (const other of [paused, forgotten]) {
        expect(ids(newRuns([whole], [other]))).toEqual({ added: [], replaced: [] });
        expect(ids(newRuns([], [other, whole]))).toEqual({ added: ['whole'], replaced: [] });
      }
      expect(ids(newRuns([paused], [whole]))).toEqual({ added: ['whole'], replaced: ['other'] });
    });
    it('both stored, as a cut sync or two phones leave them: the short one goes; two of about the same length stay', () => {
      expect(ids(newRuns([stub, long], [long, stub]))).toEqual({ added: [], replaced: ['stub'] });
      expect(ids(newRuns([half, long], [long, half]))).toEqual({ added: [], replaced: [] });
    });
    it('a long copy that does not beat every stored copy stays out, and all stored ones stay', () => {
      const main = run({ uuid: 'main', startedAt: at('23:20'), durationS: 2000 });
      expect(ids(newRuns([stub, main], [long]))).toEqual({ added: [], replaced: [] });
    });

    const sync = (stored: SyncedRun[], read: SyncedRun[]) => {
      const { added: more, replaced } = newRuns(stored, read);
      return [...stored.filter((r) => !replaced.includes(r)), ...more];
    };
    it.each([
      ['a chain of three', [stub, run({ uuid: 'middle', durationS: 2400, distanceM: 7000 }), run({ uuid: 'top', durationS: 5400, distanceM: 15000 })], 'top'],
      ['a whole run and two parts of it', [stub, run({ uuid: 'end', startedAt: at('23:25'), durationS: 1500, distanceM: 4000 }), long], 'long'],
      ['3 km that lasted longer, and 10 km', [run({ uuid: 'slow', durationS: 7200, distanceM: 3000 }), long], 'long'],
    ])('%s: the same one stays, in whatever order they come', (_n, runs, stays) => {
      const orders = (xs: RunLog[]): RunLog[][] => (xs.length < 2 ? [xs] : xs.flatMap((x) => orders(xs.filter((y) => y !== x)).map((rest) => [x, ...rest])));
      for (const order of orders(runs)) {
        expect(sync([], order).map((r) => r.uuid)).toEqual([stays]);
        expect(order.reduce<SyncedRun[]>((stored, r) => sync(stored, [r]), []).map((r) => r.uuid)).toEqual([stays]);
        expect(order.reduce<SyncedRun[]>((stored, _r, i) => sync(stored, order.slice(0, i + 1)), []).map((r) => r.uuid)).toEqual([stays]);
      }
    });

    it('the same runs read again change nothing, whatever was stored and in whatever order they came', () => {
      let seed = 7;
      const int = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
      for (let round = 0; round < 3000; round++) {
        const all = Array.from({ length: 2 + int(5) }, (_, i) =>
          run({ uuid: `r${i}`, startedAt: new Date(Date.parse(at('22:00')) + int(90) * 60_000).toISOString(), durationS: 60 * (1 + int(90)), distanceM: 1000 * int(8), avgHr: int(2) ? 150 : null }));
        const once = sync(newRuns([], all.slice(0, int(3))).added, all);
        expect(newRuns(once, [...all].reverse())).toEqual({ added: [], replaced: [] });
        expect(newRuns(once, all.slice(0, 2))).toEqual({ added: [], replaced: [] }); // the other phone has only some of them
      }
    });
  });
});

describe('matchSingleRuns', () => {
  const ids = { '2027-01-05': 7, '2027-01-07': 9 };
  it('the only run of a session day belongs to it', () => expect(matchSingleRuns(ids, [run()])).toEqual([run({ sessionId: 7 })]));
  it('each day on its own, and a run on a day without a session stays free', () =>
    expect(matchSingleRuns(ids, [run(), run({ uuid: 'r', date: '2027-01-06' }), run({ uuid: 'c', date: '2027-01-07' })]).map((r) => r.sessionId)).toEqual([7, null, 9]));
  it('several runs that day: none is matched, the runner chooses', () => {
    const day = [run(), run({ uuid: 'b', distanceM: 2000 })];
    expect(matchSingleRuns(ids, day)).toEqual(day);
  });
  it('keeps what the runner answered: a match, a "none", and the runs beside them', () => {
    for (const answer of [{ sessionId: 3 }, { sessionId: 7 }, { freeRun: true }]) {
      expect(matchSingleRuns(ids, [run(answer)])).toEqual([run(answer)]);
      expect(matchSingleRuns(ids, [run(answer), run({ uuid: 'b' })])).toEqual([run(answer), run({ uuid: 'b' })]);
    }
  });

  describe('a run under 500 m (owner 2026-12-21, A108)', () => {
    const [short, enough] = [run({ uuid: 's', distanceM: 499 }), run({ uuid: 'e', distanceM: 500 })];
    it('is not tied by itself; one of 500 m is', () => {
      expect(matchSingleRuns(ids, [short])).toEqual([short]);
      expect(matchSingleRuns(ids, [enough])).toEqual([{ ...enough, sessionId: 7 }]);
    });
    it('does not stop the real run, answered or not', () => {
      for (const answer of [{}, { freeRun: true }]) {
        expect(matchSingleRuns(ids, [{ ...short, ...answer }, run()])).toEqual([{ ...short, ...answer }, run({ sessionId: 7 })]);
      }
    });
    it('picked by the runner it holds the session: the other run is not tied too', () => {
      const picked = { ...short, sessionId: 7 };
      expect(matchSingleRuns(ids, [picked, run()])).toEqual([picked, run()]);
    });
  });
});

describe('chooseRun', () => {
  const held = run({ sessionId: 7 });
  const other = run({ uuid: 'b' });
  it('moves the session to the other run, freeing the session of the first one first', () =>
    expect(chooseRun([held, other], other, 7)).toEqual([run(), run({ uuid: 'b', sessionId: 7 })]));
  it('a run swapped out by a corrected pick is tied by itself once it is the only one left (B24)', () => {
    const [left] = chooseRun([held, other], other, 7);
    expect(matchSingleRuns({ '2027-01-05': 7 }, [left as RunLog])).toEqual([held]);
  });
  it('choosing the matched run again releases it', () =>
    expect(chooseRun([held, other], held, 7)).toEqual([run({ freeRun: true })]));
});

describe('keepAnswers', () => {
  const again = run({ uuid: 'new', distanceM: 8010 });
  const other = run({ uuid: 'other', startedAt: at('12:00') });
  it('a run written again takes the answer of the deleted one: a pick and a release (A79)', () => {
    for (const answer of [{ sessionId: 7 }, { freeRun: true }]) {
      expect(keepAnswers([run(answer)], [again, other])).toEqual([{ ...again, ...answer }, other]);
    }
  });
  it('without an answer, or without a deleted run, the added runs have none', () => {
    expect(keepAnswers([run()], [again])).toEqual([again]);
    expect(keepAnswers([], [again])).toEqual([again]);
  });
  it('gives a session to one run only when a run comes back in two parts', () => {
    const parts = [run({ uuid: 'p1', durationS: 1300 }), run({ uuid: 'p2', startedAt: at('23:22'), durationS: 1300 })];
    expect(keepAnswers([run({ sessionId: 7 })], parts).map((r) => r.sessionId)).toEqual([7, null]);
  });
  it('two deleted parts that come back as one: the answered part counts', () => {
    const parts = [run({ uuid: 'p1', durationS: 1300 }), run({ uuid: 'p2', startedAt: at('23:22'), durationS: 1300, sessionId: 7 })];
    expect(keepAnswers(parts, [again])).toEqual([{ ...again, sessionId: 7 }]);
  });
  it('a pick wins over a release when both parts come back as one, in either order', () => {
    const released = run({ uuid: 'p1', durationS: 1300, freeRun: true });
    const tied = run({ uuid: 'p2', startedAt: at('23:22'), durationS: 1300, sessionId: 7 });
    for (const deleted of [[released, tied], [tied, released]]) expect(keepAnswers(deleted, [again])).toEqual([{ ...again, sessionId: 7 }]);
  });
});

describe('weekRunKm', () => {
  const RACE = '2027-01-10';
  const week = [
    run({ uuid: '1', date: '2027-01-03' }), // the Sunday before
    run({ uuid: '2', date: '2027-01-04', sessionId: 1 }),
    run({ uuid: '3', date: '2027-01-06', freeRun: true, distanceM: 5240 }),
  ];
  const km = (runs: RunLog[], races = { [RACE]: 99 }) => weekRunKm('2027-01-04', [...week, ...runs], races);
  const race = run({ uuid: 'race', date: RACE, distanceM: 21100 });
  const jog = run({ uuid: 'jog', date: RACE, distanceM: 2000 });

  it('counts every run Monday to Sunday, matched or free, without the race', () =>
    expect(km([{ ...race, sessionId: 99 }])).toBeCloseTo(13.24));
  it('until a run is tied to the race, no run of its day counts, released ones included (B45)', () => {
    expect(km([race, jog])).toBeCloseTo(13.24);
    expect(km([{ ...race, freeRun: true }, jog])).toBeCloseTo(13.24);
    expect(km([{ ...race, freeRun: true }, { ...jog, freeRun: true }])).toBeCloseTo(13.24);
  });
  it('once one is tied, the others count', () => {
    expect(km([{ ...race, sessionId: 99 }, jog])).toBeCloseTo(15.24);
    expect(km([{ ...race, freeRun: true }, { ...jog, sessionId: 99 }])).toBeCloseTo(13.24 + 21.1);
  });
  it('a run picked for another session is not the race: it counts', () => expect(km([race, { ...jog, sessionId: 5 }])).toBeCloseTo(15.24));
  it('two races, one of an earlier plan: each day on its own', () => {
    const early = run({ uuid: 'early', date: '2027-01-05', distanceM: 10000 });
    const races = { '2027-01-05': 98, [RACE]: 99 };
    expect(km([{ ...early, sessionId: 98 }, race], races)).toBeCloseTo(13.24);
    expect(km([early, { ...race, sessionId: 99 }, jog], races)).toBeCloseTo(15.24);
  });
});
