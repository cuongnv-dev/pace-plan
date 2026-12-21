import { PLAN_WEEKS } from '@paceplan/core';

import { readProfile } from '../runnerProfile.logic';
import type { GoalValues, ProfileValues } from '@/data/planDraft';

const TODAY = '2026-12-15';
const hm: GoalValues = { goal: 'HM', raceDate: new Date(2027, 3, 20, 12), goalTime: '1:45:00' };
const fm: GoalValues = { goal: 'FM', raceDate: new Date(2027, 3, 20, 12), goalTime: '3:45:00' };
const base: ProfileValues = {
  km: '40', longestUnit: 'km', longest: '15', runsPerWeek: 4, longRunDay: 6,
  fastWorkouts: null, consistentWeeks: '6+',
  name: '', birthYear: '', sex: null, weightKg: '', heightCm: '',
};
const read = (v: Partial<ProfileValues>, goal = hm) => readProfile({ ...base, ...v }, goal, 50, TODAY);

describe('readProfile', () => {
  it('a valid HM form gives the plan input and an all-null profile', () => {
    const r = read({});
    expect(r).toMatchObject({
      ok: true,
      input: { goal: 'HM', today: TODAY, raceDate: '2027-04-20', goalTimeS: 6300, currentKmPerWeek: 40, longestRunKm: 15, vdot: 50, runsPerWeek: 4, longRunDay: 6, consistentWeeks: '6+' },
      personal: { displayName: null, birthYear: null, sex: null, weightKg: null, heightCm: null },
    });
    expect(r.ok && r.input.fastWorkouts6w).toBeUndefined();
  });

  it('FM needs the fast-workout answer and keeps it', () => {
    expect(read({ km: '60', longest: '25' }, fm)).toMatchObject({ ok: false, errors: { fastWorkouts: 'required' } });
    expect(read({ km: '60', longest: '25', fastWorkouts: false }, fm)).toMatchObject({ ok: true, input: { fastWorkouts6w: false } });
  });

  it('unanswered questions and non-numbers are field errors', () => {
    expect(read({ consistentWeeks: null, km: 'abc', longest: '' })).toMatchObject({
      ok: false,
      errors: { consistentWeeks: 'required', km: 'notNumber', longest: 'notNumber' },
    });
  });

  it('40 km a week with a 45 km longest run: error on longest (Review Focus 5)', () => {
    expect(read({ longest: '45' })).toMatchObject({ ok: false, errors: { longest: 'longestRunOutOfRange' } });
  });

  it('20 km a week with 300 minutes: error on longest too', () => {
    const r = read({ km: '20', longestUnit: 'min', longest: '300', fastWorkouts: true }, fm);
    expect(r).toMatchObject({ ok: false, errors: { longest: expect.stringMatching(/^longestRun/) } });
  });

  it('HM at 8 km a week with a 5 km longest run blocks the form', () => {
    expect(read({ km: '8', longest: '5' })).toMatchObject({ ok: false, errors: {}, blocks: expect.arrayContaining(['hmKmTooLow']) });
  });

  it('a short longest run does not block an HM; few km block an FM', () => {
    expect(readProfile({ ...base, longest: '5' }, hm, 60, TODAY)).toMatchObject({ ok: true });
    expect(read({ km: '15', longest: '10', fastWorkouts: false }, fm)).toMatchObject({ ok: false, errors: {}, blocks: ['fmKmTooLow'] });
  });

  it.each([['', 'notNumber'], ['12', undefined], ['400', 'longestRunOutOfRange']])('too few km say so as soon as the km are typed, with %j as the longest run (A5)', (longest, error) => {
    const r = read({ km: '4', longest });
    expect(r).toMatchObject({ ok: false, blocks: ['hmKmTooLow'] });
    if (error) expect(r).toMatchObject({ errors: { longest: error } });
  });

  it('no km, no minimum to check', () => {
    expect(read({ km: '', longest: '5' })).toMatchObject({ blocks: [] });
    expect(read({ km: '201', longest: '5' })).toMatchObject({ errors: { km: 'kmOutOfRange' }, blocks: [] });
  });

  it('a date that rolled past the window goes to blocks', () => {
    const r = readProfile(base, { ...hm, raceDate: new Date(2027, 0, 1, 12) }, 50, TODAY);
    expect(r).toMatchObject({ ok: false, blocks: ['raceTooSoon'] });
    expect(PLAN_WEEKS.minDaysOut).toBe(84);
  });

  it('reads the optional fields: name trimmed, 62,5 kg, height whole, sex', () => {
    expect(read({ name: '  Lan  ', birthYear: '1990', sex: 'female', weightKg: '62,5', heightCm: '165' })).toMatchObject({
      ok: true,
      personal: { displayName: 'Lan', birthYear: 1990, sex: 'female', weightKg: 62.5, heightCm: 165 },
    });
  });

  it('keeps weight to one decimal and the name to 100 characters', () => {
    const r = read({ weightKg: '62.456', name: 'x'.repeat(120) });
    expect(r).toMatchObject({ ok: true, personal: { weightKg: 62.5 } });
    expect(r.ok && r.personal.displayName).toHaveLength(100);
  });

  it('a bad optional field does not hide the plan errors', () => {
    expect(read({ longest: '45', weightKg: '20' })).toMatchObject({ ok: false, errors: { longest: 'longestRunOutOfRange', weightKg: 'weight' } });
  });

  it.each([
    ['birthYear', '1800'], ['birthYear', '2020'], ['weightKg', '20'], ['weightKg', 'abc'], ['heightCm', '250'], ['heightCm', '170,5'],
  ] as const)('%s "%s" is an error on that field', (key, value) => {
    expect(read({ [key]: value })).toMatchObject({ ok: false, errors: { [key]: expect.any(String) } });
  });
});
