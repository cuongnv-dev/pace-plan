import { goalTimeParams } from '@/data/goalTime.logic';
import i18n from '@/i18n';

import { readGoal } from '../createPlan.logic';

const raceDate = (iso: string) => new Date(`${iso}T12:00:00`);
const base = { goal: 'HM' as const, raceDate: raceDate('2027-04-20'), goalTime: '1:45:00' };

describe('readGoal', () => {
  it('accepts a goal 126 days out and returns the goal time in seconds', () => {
    expect(readGoal(base, '2026-12-15')).toEqual({ ok: true, goalTimeS: 6300 });
  });

  it('a date 83 days out is too soon, 183 days out too far', () => {
    expect(readGoal({ ...base, raceDate: raceDate('2027-03-08') }, '2026-12-15')).toEqual({ ok: false, errors: { raceDate: 'raceTooSoon' } });
    expect(readGoal({ ...base, raceDate: raceDate('2027-06-16') }, '2026-12-15')).toEqual({ ok: false, errors: { raceDate: 'raceTooFar' } });
  });

  it('430 typed for 4:30 is faster than VDOT 85: a goal-time error (Review Focus 1)', () => {
    expect(readGoal({ ...base, goal: 'FM', goalTime: '4:30' }, '2026-12-15')).toEqual({ ok: false, errors: { goalTime: 'goalTimeOutOfRange' } });
  });

  it.each(['HM', 'FM'] as const)('%s: both ends of the range the error names are accepted, a second beyond is not (A18)', (goal) => {
    const { min, max } = goalTimeParams(goal, i18n.t);
    for (const goalTime of [min, max]) expect(readGoal({ ...base, goal, goalTime }, '2026-12-15').ok).toBe(true);
    const faster = min.replace(/\d$/, (digit) => String(Number(digit) - 1));
    for (const goalTime of [faster, '6:00:01']) expect(readGoal({ ...base, goal, goalTime }, '2026-12-15').ok).toBe(false);
  });

  it('an empty goal time is a syntax error', () => {
    expect(readGoal({ ...base, goalTime: '' }, '2026-12-15')).toEqual({ ok: false, errors: { goalTime: 'goalTimeInvalid' } });
  });
});
