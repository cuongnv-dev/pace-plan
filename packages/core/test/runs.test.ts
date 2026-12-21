import { describe, expect, it } from 'vitest';
import { chooseRun, keepAnswers, newRuns, matchSingleRuns, weekRunKm, type RunLog } from '../src/index';

const run = (over: Partial<RunLog> = {}): RunLog => ({
  uuid: 'a', startedAt: '2027-01-04T23:00:00.000Z', date: '2027-01-05', distanceM: 8000, durationS: 2700, endedAt: null, avgHr: 148, sessionId: null, freeRun: false, ...over,
});
const at = (hhmm: string) => `2027-01-04T${hhmm}:00.000Z`;

describe('newRuns', () => {
  it('a stored id is not new', () => expect(newRuns([run()], [run()])).toEqual([]));
  it('a copy of a stored run from another app is not new', () =>
    expect(newRuns([run()], [run({ uuid: 'b', startedAt: at('23:01'), distanceM: 8050 })])).toEqual([]));
  it('of two new copies, the one with a heart rate stays', () => {
    const strava = run({ uuid: 'b', avgHr: null, distanceM: 8100 });
    expect(newRuns([], [strava, run()]).map((r) => r.uuid)).toEqual(['a']);
  });
  it('of two new copies without one, the longer stays', () =>
    expect(newRuns([], [run({ avgHr: null }), run({ uuid: 'b', avgHr: null, distanceM: 8100 })]).map((r) => r.uuid)).toEqual(['b']));
  it('a warm-up that ends as the main run starts is its own run', () =>
    expect(newRuns([], [run({ uuid: 'w', startedAt: at('22:45'), durationS: 900 }), run()])).toHaveLength(2));
  it('exactly half of the shorter run is still two runs', () =>
    expect(newRuns([run()], [run({ uuid: 'b', startedAt: at('23:35'), durationS: 1200 })])).toHaveLength(1));

  // A watch run 23:00–00:10 with 40 minutes of running; another app wrote its last 20 minutes as a run of its own (A78).
  const paused = { durationS: 2400, endedAt: '2027-01-05T00:10:00.000Z' };
  const second = run({ uuid: 'b', startedAt: at('23:50'), durationS: 1200, avgHr: null, distanceM: 4000 });
  it('a run with a long pause lasts until its end: its second half from another app is not new', () => {
    expect(newRuns([run(paused)], [second])).toEqual([]);
    expect(newRuns([], [second, run(paused)]).map((r) => r.uuid)).toEqual(['a']);
    expect(newRuns([run(paused)], [{ ...second, endedAt: '2027-01-05T00:10:00.000Z' }])).toEqual([]);
  });
  it('the pauses of the shorter run count in its length: 20 shared minutes of 60, 20 of them run, are two runs', () => {
    const long = run({ durationS: 5400 }); // 23:00–00:30
    const short = run({ uuid: 'b', startedAt: '2027-01-05T00:10:00.000Z', durationS: 1200, endedAt: '2027-01-05T01:10:00.000Z' });
    expect(newRuns([long], [short])).toEqual([short]);
  });
  it('without an end, as in runs stored before, the run lasts its duration', () =>
    expect(newRuns([run({ ...paused, endedAt: null })], [second])).toHaveLength(1));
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
  it('counts every run Monday to Sunday, matched or free, without the race', () => {
    const runs = [
      run({ uuid: '1', date: '2027-01-03' }), // the Sunday before
      run({ uuid: '2', date: '2027-01-04', sessionId: 1 }),
      run({ uuid: '3', date: '2027-01-06', freeRun: true, distanceM: 5240 }),
      run({ uuid: '4', date: '2027-01-10', sessionId: 99, distanceM: 21100 }),
    ];
    expect(weekRunKm('2027-01-04', runs, 99)).toBeCloseTo(13.24);
  });
});
