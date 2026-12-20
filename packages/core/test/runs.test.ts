import { describe, expect, it } from 'vitest';
import { chooseRun, newRuns, matchSingleRuns, weekRunKm, type RunLog } from '../src/index';

const run = (over: Partial<RunLog> = {}): RunLog => ({
  uuid: 'a', startedAt: '2027-01-04T23:00:00.000Z', date: '2027-01-05', distanceM: 8000, durationS: 2700, avgHr: 148, sessionId: null, freeRun: false, ...over,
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
  it('moves the session to the other run, releasing the first one first', () =>
    expect(chooseRun([held, other], other, 7)).toEqual([run({ freeRun: true }), run({ uuid: 'b', sessionId: 7 })]));
  it('choosing the matched run again releases it', () =>
    expect(chooseRun([held, other], held, 7)).toEqual([run({ freeRun: true })]));
});

describe('weekRunKm', () => {
  it('counts every run Monday to Sunday, matched or free, without the race', () => {
    const runs = [
      run({ uuid: '1', date: '2027-01-03' }), // the Sunday before
      run({ uuid: '2', date: '2027-01-04', sessionId: 1 }),
      run({ uuid: '3', date: '2027-01-06', freeRun: true, distanceM: 5240 }),
      run({ uuid: '4', date: '2027-01-10', sessionId: 99, distanceM: 21100 }),
    ];
    expect(weekRunKm('2027-01-04', runs, 99)).toBe(13.2); // one decimal
  });
});
