import type { PlanInput } from '@paceplan/core';

import type { PlanDraft } from '../planDraft';

let user: string | null;
const as = (id: string | null) => void (user = id);
const text = () => localStorage.getItem('planDraft') ?? undefined;

/** The module as a new start of the app finds it: its memory is empty, the phone's storage is not. */
const start = () => {
  let draft!: typeof import('../planDraft');
  jest.isolateModules(() => {
    const { storedSession } = jest.requireMock<typeof import('@/auth/supabase')>('@/auth/supabase');
    jest.mocked(storedSession).mockImplementation(() => (user === null ? null : ({ user: { id: user } } as never)));
    draft = jest.requireActual<typeof import('../planDraft')>('../planDraft');
  });
  return draft;
};

const goal = { goal: 'FM' as const, raceDate: new Date(2027, 3, 21), goalTime: '4:00:00' };
const answers = { km: '60', longestUnit: 'km' as const, longest: '18,5', runsPerWeek: 5 as const, longRunDay: 6 as const, fastWorkouts: true, consistentWeeks: '6+' as const };
const personal = { name: 'Lan-secret', birthYear: '1990', sex: 'female' as const, weightKg: '58,5', heightCm: '165' };
const saved = { displayName: 'Lan-secret', birthYear: 1990, sex: 'female' as const, weightKg: 58.5, heightCm: 165 };
const pending = { distanceM: 10000, durationS: 3000, date: '2026-12-20' };
const input = { goal: 'FM', today: '2026-12-21', fmPlan: 'cycle4' } as PlanInput;
const whole: PlanDraft = { goal, profile: { ...answers, ...personal }, profileKnown: saved, personal: saved, input, pending, firstResult: pending };

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 21, 10) });
  localStorage.clear();
  as('a');
});
afterEach(() => jest.useRealTimers());

describe('the draft of a plan, kept on the phone (S6, D8)', () => {
  it('after the app was killed, the goal, the answers and the result are there again, the personal fields are not', () => {
    start().patchPlanDraft(whole);
    // `input` comes back only to be compared with: a plan is never made from it without going through the steps.
    expect(start().getPlanDraft()).toEqual({ goal, profile: answers, pending, lastInput: input });
  });

  it('no personal field is written to the phone', () => {
    start().patchPlanDraft(whole);
    expect(text()).toContain('18,5');
    for (const secret of ['Lan-secret', '1990', 'female', '58', '165']) expect(text()).not.toContain(secret);
  });

  it('saving personal data first thing after a start leaves the kept answers alone', () => {
    start().patchPlanDraft(whole);
    start().dropDraftPersonal();
    expect(start().getPlanDraft()).toMatchObject({ goal, profile: answers });
  });

  it('is of the account that typed it', () => {
    start().patchPlanDraft(whole);
    as('b');
    expect(start().getPlanDraft()).toEqual({});
  });

  it('is read once the account is known: the first screens of a start may come before it', () => {
    start().patchPlanDraft(whole);
    as(null);
    const { getPlanDraft } = start();
    expect(getPlanDraft()).toEqual({});
    as('a');
    expect(getPlanDraft().goal).toEqual(goal);
  });

  it('is gone from the phone once it is cleared (the plan is saved, or signed out)', () => {
    const { patchPlanDraft, clearPlanDraft } = start();
    patchPlanDraft(whole);
    clearPlanDraft();
    expect(text()).toBeUndefined();
    expect(start().getPlanDraft()).toEqual({});
  });

  it('nothing is written signed out, nor for a result alone', () => {
    start().patchPlanDraft({ pending });
    expect(text()).toBeUndefined();
    as(null);
    start().patchPlanDraft({ goal });
    expect(text()).toBeUndefined();
  });

  it('a result typed over on the calculator is gone from the phone too', () => {
    const { patchPlanDraft } = start();
    patchPlanDraft(whole);
    patchPlanDraft({ pending: undefined });
    expect(start().getPlanDraft()).not.toHaveProperty('pending');
  });

  it('a storage that fails does not stop the form', () => {
    const { patchPlanDraft, getPlanDraft, clearPlanDraft } = start();
    const broken = jest.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('disk full');
    });
    const gone = jest.spyOn(localStorage, 'removeItem').mockImplementation(() => {
      throw new Error('disk full');
    });
    patchPlanDraft({ goal });
    expect(getPlanDraft()).toEqual({ goal });
    clearPlanDraft();
    expect(getPlanDraft()).toEqual({});
    broken.mockRestore();
    gone.mockRestore();
  });

  it.each(['{"userId":"a","goal":', '[]', '"x"', '7', 'null', '{"userId":"a"}', '{"userId":"a","goal":null,"answers":[],"pending":1,"input":"x"}'])('%s is ignored', (stored) => {
    localStorage.setItem('planDraft', stored);
    expect(start().getPlanDraft()).toEqual({});
  });

  it.each([
    ['goal', { goal: 'marathon' }], ['goal', { raceDate: '2027-02-30' }], ['goal', { raceDate: 5 }], ['goal', { goalTime: null }],
    ['answers', { km: 60 }], ['answers', { longestUnit: 'mile' }], ['answers', { longest: null }], ['answers', { runsPerWeek: 9 }], ['answers', { runsPerWeek: 4.5 }],
    ['answers', { longRunDay: 7 }], ['answers', { fastWorkouts: 'yes' }], ['answers', { consistentWeeks: 'long' }],
    ['pending', { distanceM: '10000' }], ['pending', { durationS: null }], ['pending', { durationS: 1 }], ['pending', { date: 'hôm qua' }], ['pending', { date: '2027-01-01' }],
  ])('a stored %s with %j is left out, the rest stays', (part, wrong) => {
    start().patchPlanDraft(whole);
    const stored = JSON.parse(text() as string);
    localStorage.setItem('planDraft', JSON.stringify({ ...stored, [part]: { ...stored[part], ...wrong } }));
    expect(start().getPlanDraft()).toEqual({ goal, profile: answers, pending, lastInput: input, [part === 'answers' ? 'profile' : part]: undefined });
  });
});
