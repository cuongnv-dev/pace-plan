import type { Session, Step } from '@paceplan/core';

import { adviceKeys } from '../session.logic';

const E: Step = { zone: 'E', distanceM: 3000 };
const T: Step = { zone: 'T', durationS: 600 };
const M: Step = { zone: 'M', distanceM: 5000 };
const R: Step = { zone: 'R', distanceM: 200, repeat: 4 };
const STRIDES: Step = { zone: 'R', durationS: 20, repeat: 6 };

describe('adviceKeys', () => {
  it.each<[string, Session['kind'], Step[], string[]]>([
    ['an easy run', 'easy', [E], ['easy']],
    ['an easy run with strides', 'easy', [E, STRIDES], ['easy', 'strides']],
    ['a plain long run', 'long', [E], ['long']],
    ['a long run with fast parts: theirs, not "keep the E pace"', 'long', [E, M, T, E], ['M', 'T']],
    ['every fast zone once, in order', 'quality', [E, T, R, T, E], ['T', 'R']],
    ['T with strides', 'quality', [E, STRIDES, T], ['T', 'strides']],
    ['the race', 'race', [{ zone: 'race', distanceM: 42195 }], []],
  ])('%s', (_n, kind, steps, keys) => {
    expect(adviceKeys({ date: '2027-01-04', kind, steps })).toEqual(keys);
  });
});
