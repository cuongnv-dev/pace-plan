import { formatMinSec, formatPace, generatePlan, pacesForVdot, type FmPlanId, type PlanInput, type Session, type Step } from '@paceplan/core';

import i18n from '@/i18n';

import { barZone, groupSteps, lineBlocks, mainZones, sessionCard, sessionLines, sessionParts, sessionTimeText, sessionTitle, spokenLine } from '../sessionCard.logic';

const t = i18n.t.bind(i18n);
const p = pacesForVdot(50);
const session = (steps: Step[], over: Partial<Session> = {}): Session => ({ date: '2027-01-04', kind: 'quality', steps, ...over });
const lines = (steps: Step[]) => sessionLines(session(steps), p, t);

const E2: Step = { zone: 'E', distanceM: 2000 };
const STRIDES: Step = { zone: 'R', durationS: 20, repeat: 6, recoveryS: 60, recovery: 'rest' };
const SET: Step[] = [
  { zone: 'R', distanceM: 200, repeat: 2, recoveryM: 200 },
  { zone: 'E', distanceM: 400 },
  { zone: 'R', distanceM: 400 },
  { zone: 'E', distanceM: 200 },
];

const base: PlanInput = {
  goal: 'FM', today: '2026-12-16', raceDate: '2027-04-21', goalTimeS: 14400, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60,
  longestRunKm: 22, longestRunMin: 125, vdot: 50, fastWorkouts6w: true, consistentWeeks: '6+',
};
const high = { currentKmPerWeek: 130, longestRunKm: 28, runsPerWeek: 6 } as const;
const FM: Record<FmPlanId, Partial<PlanInput>> = {
  basic: { currentKmPerWeek: 30, longestRunKm: 12 }, '2Q': {}, cycle4: { raceDate: '2027-06-09' }, cycle5: {}, final18: high, final18Time: high,
  final12: { raceDate: '2027-03-17' },
};
const plans: [string, PlanInput][] = [
  ['HM', { ...base, goal: 'HM', goalTimeS: 6300 }],
  ...Object.entries(FM).map(([id, over]): [string, PlanInput] => [id, { ...base, ...over, fmPlan: id as FmPlanId }]),
];

describe('sessionLines', () => {
  it.each<[string, Step, string, string | null]>([
    ['reps by distance with a timed jog', { zone: 'I', distanceM: 1000, repeat: 5, recoveryS: 180, recovery: 'jog' }, '5 × 1 km', 'Chạy nhẹ 3 phút giữa các lần'],
    ['reps with a jog by distance', { zone: 'R', distanceM: 400, repeat: 4, recoveryM: 400 }, '4 × 400 m', 'Chạy nhẹ 400 m giữa các lần'],
    ['minutes win over the derived distance', { zone: 'T', durationS: 1200, distanceM: 4700 }, '20 phút', null],
    ['minutes and seconds', { zone: 'T', durationS: 287, distanceM: 1132, repeat: 6, recoveryS: 60, recovery: 'rest' }, '6 × 4 phút 47 giây', 'Nghỉ hoàn toàn 1 phút giữa các lần'],
    ['strides', STRIDES, '6 × 20 giây', 'Nghỉ hoàn toàn 1 phút giữa các lần'],
    ['a T rep with a jog', { zone: 'T', distanceM: 800, repeat: 5, recoveryS: 120, recovery: 'jog' }, '5 × 800 m', 'Chạy nhẹ 2 phút giữa các lần'],
    ['a plan saved before the kind of recovery', { zone: 'T', distanceM: 800, repeat: 5, recoveryS: 120 }, '5 × 800 m', 'Nghỉ 2 phút giữa các lần'],
    ['a short distance', { zone: 'E', distanceM: 200 }, '200 m', null],
    ['a timed jog with the estimate of its distance', { zone: 'I', distanceM: 1000, repeat: 5, recoveryS: 180, recoveryM: 545, recovery: 'jog' }, '5 × 1 km', 'Chạy nhẹ 3 phút giữa các lần'],
    ['run and walk', { zone: 'E', durationS: 60, distanceM: 179, repeat: 15, recoveryS: 60, recovery: 'walk' }, '15 × 1 phút', 'Đi bộ 1 phút giữa các lần'],
    ['a rest of 0 s is not shown', { zone: 'T', distanceM: 1000, repeat: 3, recoveryS: 0 }, '3 × 1 km', null],
    ['999 m stays in metres, 1200 m and 1600 m reps are km', { zone: 'I', distanceM: 1200, repeat: 3, recoveryM: 1600 }, '3 × 1,2 km', 'Chạy nhẹ 1,6 km giữa các lần'],
    ['a recovery of minutes and seconds', { zone: 'T', distanceM: 999, repeat: 3, recoveryS: 210, recovery: 'jog' }, '3 × 999 m', 'Chạy nhẹ 3 phút 30 giây giữa các lần'],
  ])('%s', (_n, step, text, rest) => {
    expect(lines([step, E2])[0]).toMatchObject({ text, rest });
  });

  it('E shows its pace range, the fast zones one pace, walking and the race none', () => {
    expect(lines([{ zone: 'E', distanceM: 8500 }])[0]).toMatchObject({ text: '8,5 km', pace: `${formatMinSec(p.E.fast)}–${formatPace(p.E.slow)}` });
    for (const zone of ['M', 'T', 'I', 'R'] as const) expect(lines([{ zone, distanceM: 5000 }])[0]?.pace).toBe(formatPace(p[zone]));
    expect(lines([{ zone: 'W', durationS: 300, distanceM: 500 }])[0]).toMatchObject({ text: '5 phút', pace: null });
    expect(lines([{ zone: 'race', distanceM: 21097.5 }])[0]).toMatchObject({ text: '21,1 km', pace: null });
    expect(lines([{ zone: 'race', distanceM: 42195 }])[0]?.text).toBe('42,2 km');
  });

  it('names every zone; strides are not R reps', () => {
    const names = lines([E2, { zone: 'M', distanceM: 5000 }, { zone: 'T', distanceM: 5000 }, { zone: 'I', distanceM: 800 }, { zone: 'R', distanceM: 200 }, { zone: 'W', durationS: 300 }, STRIDES]);
    expect(names.map((l) => l.name)).toEqual(['Easy', 'Marathon', 'Threshold', 'Interval', 'Repetition', null, 'Strides, chạy nhanh mà thả lỏng']);
  });

  it('a repeated block is written once, with its times and its length on the first line', () => {
    const res = lines([E2, ...SET, ...SET, ...SET, E2]);
    expect(res).toHaveLength(6);
    expect(res.map((l) => l.times)).toEqual([undefined, 3, undefined, undefined, undefined, undefined]);
    expect(lineBlocks(res).map((b) => b.length)).toEqual([1, 4, 1]);
  });
});

describe('the rest after the last rep (owner 2026-12-20)', () => {
  const T: Step = { zone: 'T', distanceM: 3200, recoveryS: 120, recovery: 'rest' };
  const rests = (steps: Step[]) => lines(steps).map((l) => l.rest);
  it('reps before another fast step rest after each one; the last fast step goes straight into the easy run', () => {
    const steps: Step[] = [{ zone: 'E', durationS: 2400 }, { ...T, distanceM: 2400, repeat: 2 }, { ...T, repeat: 1, recoveryS: 60 }, { zone: 'E', distanceM: 3200 }];
    expect(rests(steps)).toEqual([null, 'Nghỉ hoàn toàn 2 phút sau mỗi lần', null, null]);
  });

  it('is left out at the end, kept when a fast step still comes, between reps and inside a repeated block', () => {
    expect(rests([E2, T])).toEqual([null, null]);
    expect(rests([T, E2])).toEqual([null, null]);
    expect(rests([T, { ...T, distanceM: 1600 }])).toEqual(['Nghỉ hoàn toàn 2 phút', null]);
    expect(rests([T, E2, { ...T, distanceM: 1600 }])).toEqual(['Nghỉ hoàn toàn 2 phút', null, null]);
    expect(rests([{ ...T, repeat: 1 }])).toEqual([null]);
    expect(rests([{ ...T, repeat: 2 }])).toEqual(['Nghỉ hoàn toàn 2 phút giữa các lần']);
    expect(rests([E2, T, E2, T])).toEqual([null, 'Nghỉ hoàn toàn 2 phút', null, null]);
    expect(rests([T, E2, T, E2, T])).toEqual(['Nghỉ hoàn toàn 2 phút', null, null]); // 2 × (T + E) + T
  });
});

describe('sessionParts', () => {
  const T: Step = { zone: 'T', distanceM: 4000 };
  const parts = (steps: Step[], over: Partial<Session> = {}) => {
    const s = session(steps, over);
    return sessionParts(s, sessionLines(s, p, t), p, t).map(({ title, lines: l }) => [title, l.length]);
  };
  it('splits the easy running around the fast part, E between fast steps stays in the main part', () => {
    expect(parts([E2, T, { zone: 'E', distanceM: 1000 }, T, { zone: 'W', durationS: 300 }, E2])).toEqual([['Khởi động', 1], ['Phần chính', 3], ['Thả lỏng', 2]]);
    expect(parts([E2, ...SET, ...SET, E2])).toEqual([['Khởi động', 1], ['Phần chính', 4], ['Thả lỏng', 1]]);
    expect(parts([E2, T], { kind: 'long' })).toEqual([['Khởi động', 1], ['Phần chính', 1]]);
  });
  it('calls easy running of 4 km or more an easy run, each end on its own, whatever the fast zone', () => {
    const E = (distanceM: number): Step => ({ zone: 'E', distanceM });
    const titles = (steps: Step[]) => parts(steps).map(([title]) => title);
    expect(titles([E(3900), T, E(4000)])).toEqual(['Khởi động', 'Phần chính', 'Chạy nhẹ']);
    expect(titles([E(16000), { zone: 'M', distanceM: 8000 }, E2])).toEqual(['Chạy nhẹ', 'Phần chính', 'Thả lỏng']);
    expect(titles([E2, { zone: 'E', distanceM: 2500 }, T])).toEqual(['Chạy nhẹ', 'Phần chính']);
  });
  it('counts timed easy running at the E pace, and a walk as nothing', () => {
    const min = (zone: 'E' | 'W', m: number): Step => ({ zone, durationS: m * 60 });
    expect(parts([min('E', 10), T, min('E', 60)]).map(([title]) => title)).toEqual(['Khởi động', 'Phần chính', 'Chạy nhẹ']);
    expect(parts([min('E', 10), min('W', 60), T]).map(([title]) => title)).toEqual(['Khởi động', 'Phần chính']);
  });
  it('counts a timed part by its time, also when it holds an estimated distance (B9)', () => {
    const min = (m: number, distanceM: number): Step => ({ zone: 'E', durationS: m * 60, distanceM });
    // At VDOT 50 the middle of E is 5:16 /km: 20 minutes are 3.8 km and 30 minutes 5.7 km, whatever the estimate says.
    expect(parts([min(20, 4000), T, min(30, 3900)]).map(([title]) => title)).toEqual(['Khởi động', 'Phần chính', 'Chạy nhẹ']);
  });
  it('never folds the warm-up or the cool-down into a repeated block (B10)', () => {
    const M: Step = { zone: 'M', distanceM: 9700 };
    const E16: Step = { zone: 'E', distanceM: 1600 };
    expect(parts([{ zone: 'E', distanceM: 3200 }, M, E16, M, E16])).toEqual([['Khởi động', 1], ['Phần chính', 3], ['Thả lỏng', 1]]);
    expect(parts([E2, T, E2, T])).toEqual([['Khởi động', 1], ['Phần chính', 3]]);
    expect(parts([E2, T, E2, T, E2, T, E2])).toEqual([['Khởi động', 1], ['Phần chính', 3], ['Thả lỏng', 1]]); // 2 × (T + E) + T
  });
  it('is one part without a title for E, E + strides, a run all at one zone and the race', () => {
    expect(parts([E2], { kind: 'easy' })).toEqual([[null, 1]]);
    expect(parts([E2, STRIDES], { kind: 'easy' })).toEqual([[null, 2]]);
    expect(parts([T])).toEqual([[null, 1]]);
    expect(parts([{ zone: 'race', distanceM: 42195 }], { kind: 'race' })).toEqual([[null, 1]]);
  });
});

describe('sessionTimeText', () => {
  const time = (steps: Step[]) => sessionTimeText(session(steps), p, t);
  it('is a range to the nearest 5 minutes, one figure when both ends agree, none for the race', () => {
    expect(time([{ zone: 'E', distanceM: 10_000 }])).toBe('Khoảng 50–55 phút');
    expect(time([{ zone: 'E', distanceM: 12_000 }])).toBe('Khoảng 1 giờ – 1 giờ 5 phút');
    expect(time([{ zone: 'E', durationS: 1800 }])).toBe('Khoảng 30 phút');
    expect(time([{ zone: 'race', distanceM: 21097.5 }])).toBeNull();
  });
});

describe('groupSteps', () => {
  it('finds the repeated sets between warm-up and cool-down', () => {
    expect(groupSteps([E2, ...SET, ...SET, ...SET, E2])).toEqual([
      { times: 1, steps: [E2] },
      { times: 3, steps: SET },
      { times: 1, steps: [E2] },
    ]);
  });

  it('compares steps by value, whatever the key order', () => {
    const a: Step[] = [{ zone: 'T', durationS: 300, recoveryS: 60 }, E2];
    const b: Step[] = [{ recoveryS: 60, durationS: 300, zone: 'T' }, E2];
    expect(groupSteps([...a, ...b, STRIDES])).toEqual([{ times: 2, steps: a }, { times: 1, steps: [STRIDES] }]);
  });

  it('keeps an easy first and last step out of a block with a fast step, and folds runs with walks whole', () => {
    const T: Step = { zone: 'T', distanceM: 4000 };
    const W: Step = { zone: 'W', durationS: 60 };
    const shape = (steps: Step[]) => groupSteps(steps).map((g) => [g.times, g.steps.length]);
    expect(shape([E2, T, E2, T, E2, T, E2])).toEqual([[1, 1], [2, 2], [1, 1], [1, 1]]);
    expect(shape([E2, W, E2, W, E2, W])).toEqual([[3, 2]]);
    expect(shape([E2, W, E2, W, T, E2])).toEqual([[2, 2], [1, 1], [1, 1]]);
    expect(groupSteps([])).toEqual([]);
  });

  it('does not group two equal steps alone', () => {
    expect(groupSteps([E2, E2]).map((g) => g.times)).toEqual([1, 1]);
  });
});

describe.each(plans)('every session of a %s plan', (_id, input) => {
  const plan = generatePlan(input);
  const sessions = plan.weeks.flatMap((w) => w.sessions);

  it('ungroups to the same steps', () => {
    for (const s of sessions) expect(groupSteps(s.steps).flatMap((g) => Array.from({ length: g.times }, () => g.steps).flat())).toEqual(s.steps);
  });

  it('reads well: a title, some lines, no empty or zero figure, at most one decimal in the session km', () => {
    for (const s of sessions) {
      const card = sessionCard(s, p, t);
      expect(card.km).toMatch(/^\d+(,\d)? km$/);
      const shown = card.parts.flatMap((part) => part.lines);
      expect(shown).toEqual(s.kind === 'race' ? [] : sessionLines(s, p, t)); // the race is its title and km
      expect(shown.length > 0).toBe(s.kind !== 'race');
      expect(shown.length).toBeLessThanOrEqual(11); // Final 12 week 6: 5 T blocks with E between them
      expect(card.time === null).toBe(s.kind === 'race');
      for (const text of [card.title, card.km, card.time ?? '-', ...shown.flatMap((l) => [l.text, l.rest ?? '-', spokenLine(l, t)])]) {
        expect(text).not.toMatch(/\d:\d\d|\d{4} m\b/); // a duration never looks like a pace
        expect(text).not.toMatch(/NaN|undefined|session\.|\{\{|(^|[^\d,])0 (km|m|phút)|^$/);
      }
    }
  });
});

describe('sessionTitle, mainZones and barZone', () => {
  const T: Step = { zone: 'T', distanceM: 4000 };
  const M: Step = { zone: 'M', distanceM: 8000 };
  const R: Step = { zone: 'R', distanceM: 200, repeat: 4, recoveryM: 200 };
  it.each<[string, Session, string, string | null]>([
    ['T and 200 m reps', session([E2, T, R, E2]), 'Threshold + Repetition', 'T'],
    ['M', session([E2, M]), 'Pace marathon (M)', 'M'],
    ['T with strides', session([E2, T, STRIDES]), 'Threshold (T)', 'T'],
    ['I', session([E2, { zone: 'I', distanceM: 1000, repeat: 5 }]), 'Interval (I)', 'I'],
    ['R', session([E2, R]), 'Repetition (R)', 'R'],
    ['a long run with M and T', session([E2, T, M, T], { kind: 'long' }), 'Chạy dài (Threshold + Marathon)', 'T'],
    ['a long run with more M', session([E2, M, { zone: 'T', distanceM: 1000 }, M], { kind: 'long' }), 'Chạy dài (Marathon + Threshold)', 'M'],
    ['a plain long run', session([E2], { kind: 'long' }), 'Chạy dài', 'E'],
    ['an easy run with strides', session([E2, STRIDES], { kind: 'easy' }), 'Chạy nhẹ', 'E'],
    ['a test', session([E2, T], { kind: 'test' }), 'Chạy test', 'E'],
    ['the race', session([{ zone: 'race', distanceM: 21097.5 }], { kind: 'race' }), 'Ngày đua', null],
  ])('%s', (_n, s, title, bar) => {
    expect(sessionTitle(s, t)).toBe(title);
    expect(barZone(s)).toBe(bar);
  });

  it('mainZones lists each fast zone once, in step order', () => {
    expect(mainZones(session([E2, T, R, T]))).toEqual(['T', 'R']);
  });
});

describe('sessionCard', () => {
  it('gives the date in words, km with one decimal at most, and the tags', () => {
    const card = sessionCard(session([{ zone: 'E', distanceM: 16460 }], { date: '2026-12-16', optional: true, raceSlot: true }), p, t);
    expect(card).toMatchObject({ date: 'Thứ Tư 16 tháng 12', km: '16,5 km', tags: ['Có thể bỏ qua', 'Có thể thay bằng một giải chạy'] });
    expect(sessionCard(session([{ zone: 'E', distanceM: 8000 }]), p, t)).toMatchObject({ km: '8 km', tags: [] });
  });
});

describe('spokenLine', () => {
  it('reads the zone, the text and the pace in words', () => {
    expect(spokenLine({ zone: 'I', name: 'Interval', text: '5 × 1 km', rest: 'Chạy nhẹ 3 phút giữa các lần', pace: '3:55/km' }, t)).toBe(
      'I, Interval, 5 lần 1 km, Chạy nhẹ 3 phút giữa các lần, 3 phút 55 giây mỗi km');
    expect(spokenLine({ zone: 'E', name: 'Easy', text: '8,5 km', rest: null, pace: '5:07–5:53/km' }, t)).toBe('E, Easy, 8,5 km, 5 phút 7 giây đến 5 phút 53 giây mỗi km');
    expect(spokenLine({ zone: 'T', name: 'Threshold', text: '6 × 4 phút 47 giây', rest: null, pace: null }, t)).toBe('T, Threshold, 6 lần 4 phút 47 giây');
    expect(spokenLine({ zone: 'W', name: null, text: '5 phút', rest: null, pace: null }, t)).toBe('Đi bộ 5 phút');
    expect(spokenLine({ zone: 'race', name: null, text: '21,1 km', rest: null, pace: null }, t)).toBe('21,1 km');
  });
});
