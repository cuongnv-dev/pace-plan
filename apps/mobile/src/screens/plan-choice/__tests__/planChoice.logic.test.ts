import {
  addDays, completeLongestRun, FM_SUGGEST, fmCalendar, suggestFmPlan, type FmPlanId, type FmSuggestion, type PlanInput, type SuggestReason,
} from '@paceplan/core';
import i18n from '@/i18n';
import { formatMinutes } from '@/i18n/formatMinutes';

import { planOptions } from '../planChoice.logic';

// Typecheck fails when a plan or reason is added to core and not listed here; the test then needs a text for it.
const PLANS: Record<FmPlanId, true> = { basic: true, '2Q': true, cycle4: true, cycle5: true, final18: true, final18Time: true, final12: true };
const REASONS: Record<SuggestReason, true> = {
  newRunner: true, lowVolume: true, highVolume: true, longRunTwoHours: true, longWindow: true, shortWindow: true,
  consistent: true, fiveRuns: true, steady: true, fallback: true,
};
const input = { currentKmPerWeek: 60, longestRunMin: 130, runsPerWeek: 5, today: '2027-01-01', raceDate: '2027-05-01' } as PlanInput;
const volume = { weeks: 17, peakKm: 108, totalKm: 1239, longestKm: 27.46 };
const t = i18n.t.bind(i18n);

describe('planOptions', () => {
  it('has a name, a description and a reason text for every plan and reason', () => {
    const s: FmSuggestion = {
      default: 'basic', pickedBy: 'fallback',
      offered: (Object.keys(PLANS) as FmPlanId[]).map((id, i) => ({ id, reasons: i === 0 ? (Object.keys(REASONS) as SuggestReason[]) : [], volume })),
      hidden: [],
    };
    const options = planOptions(s, input, t);
    expect(options).toHaveLength(7);
    for (const o of options) {
      expect(o.name).not.toMatch(/planChoice|^$/);
      expect(o.description).not.toMatch(/planChoice|^$/);
    }
    expect(options[0].reasons).toHaveLength(10);
    for (const r of options[0].reasons) expect(r).not.toMatch(/planChoice|\{\{/);
  });

  it('puts the suggested plan first, then the rest in offered order', () => {
    const s: FmSuggestion = {
      default: 'cycle4', pickedBy: 'longWindow',
      offered: [{ id: 'basic', reasons: [], volume }, { id: 'cycle4', reasons: ['fiveRuns'], volume }, { id: 'cycle5', reasons: [], volume }],
      hidden: [{ id: 'final12', why: 'conditions' }],
    };
    expect(planOptions(s, input, t).map((o) => [o.id, o.suggested])).toEqual([['cycle4', true], ['basic', false], ['cycle5', false]]);
  });

  it('final18Time next to the suggested final18 says it is the same frame in minutes', () => {
    const s: FmSuggestion = {
      default: 'final18', pickedBy: 'final18',
      offered: [{ id: 'final18', reasons: [], volume }, { id: 'final18Time', reasons: [], volume }],
      hidden: [],
    };
    expect(planOptions(s, input, t)[1].notMain).toBe('Giống giáo án được gợi ý, nhưng tính theo phút.');
    expect(planOptions(s, input, t)[0].description).toBe('Cho người chạy từ 125 km mỗi tuần. Các bài tính theo km. Các tuần trước đó chỉ chạy nhẹ.');
  });

  it.each([
    ['fallback', 'basic', 'Với nền tập hiện tại, "Cơ bản" hợp hơn.'],
    ['steady', 'cycle4', 'Với nền tập hiện tại, "Chu kỳ 4 tuần" hợp hơn.'],
    ['final18', 'final18', 'Với 60 km mỗi tuần, "18 tuần cuối, theo km" hợp hơn.'],
    ['longWindow', 'cycle4', 'Còn 17 tuần đến ngày đua nên "Chu kỳ 4 tuần" hợp hơn.'],
  ] as const)('picked by %s, another plan says why it is not the main choice', (pickedBy, suggested, text) => {
    const s: FmSuggestion = { default: suggested, pickedBy, offered: [{ id: suggested, reasons: [], volume }, { id: 'cycle5', reasons: [], volume }], hidden: [] };
    expect(planOptions(s, input, t)[1].notMain).toBe(text);
  });

  it('a suggested plan has no notMain line, and the others have none of reasons', () => {
    const s: FmSuggestion = { default: 'basic', pickedBy: 'lowKm', offered: [{ id: 'basic', reasons: ['lowVolume'], volume }, { id: 'cycle5', reasons: ['fiveRuns'], volume }], hidden: [] };
    const [a, b] = planOptions(s, input, t);
    expect(a).toMatchObject({ notMain: null, reasons: ['Đang chạy 60 km mỗi tuần'] });
    expect(b).toMatchObject({ notMain: 'Bạn đang chạy 60 km mỗi tuần nên giáo án này có thể nặng.', reasons: [] });
  });

  it('says the size of every plan: total km with a thousands dot, highest week, longest run with one decimal', () => {
    const s: FmSuggestion = { default: 'basic', pickedBy: 'lowKm', offered: [{ id: 'basic', reasons: [], volume: { ...volume, totalKm: 700 } }, { id: 'cycle5', reasons: [], volume }], hidden: [] };
    expect(planOptions(s, input, t).map((o) => o.size)).toEqual([
      ['Tổng 700 km · tuần cao nhất 108 km', 'Bài dài nhất 27,5 km'],
      ['Tổng 1.239 km · tuần cao nhất 108 km', 'Bài dài nhất 27,5 km'],
    ]);
  });
});

/** Real suggestions of core over runners who get different plans. */
const TODAY = '2026-12-21';
const runners: PlanInput[] = [35, 46, 60, 100, 130].flatMap((currentKmPerWeek) => ([3, 4, 5, 6] as const).flatMap((runsPerWeek) =>
  (['<4', '4-5', '6+'] as const).flatMap((consistentWeeks) => [84, 126, 133, 182].flatMap((days) => [45, 75].map((vdot) =>
    completeLongestRun({
      goal: 'FM', today: TODAY, raceDate: addDays(TODAY, days), goalTimeS: 4 * 3600, runsPerWeek, longRunDay: 6, currentKmPerWeek, longestRunKm: 30, vdot,
      fastWorkouts6w: currentKmPerWeek !== 100 || runsPerWeek !== 5, consistentWeeks,
    }))))));
const idOf = (name: string) => (Object.keys(PLANS) as FmPlanId[]).find((id) => t(`planChoice.plans.${id}.name`) === name);
const why = (s: FmSuggestion, id?: FmPlanId) => s.hidden.find((h) => h.id === id)?.why;

/** Every text a reason can have, with what must hold for the runner who reads it. */
const TRUE_FOR: [RegExp, (i: PlanInput, s: FmSuggestion, given: string) => boolean][] = [
  [/^6 tuần qua chưa tập chạy nhanh$/, (i) => !i.fastWorkouts6w],
  [/^Đang chạy (\d+) km mỗi tuần$/, (i, _s, km) => i.currentKmPerWeek === Number(km)],
  [/^Đã có buổi chạy dài (.+)$/, (i, _s, duration) => formatMinutes(i.longestRunMin ?? 0) === duration],
  [/^Còn (\d+) tuần đến ngày đua$/, (i, _s, weeks) => fmCalendar(i.today, i.raceDate).weeks.length === Number(weeks)],
  [/^Đã chạy đều từ 4 tuần trở lên$/, (i) => i.consistentWeeks !== '<4'],
  [/^Chạy (\d) buổi mỗi tuần$/, (i, _s, runs) => i.runsPerWeek === Number(runs)],
  // Most of the others: all but Final 18 by km (from 125 km) are hidden, and it is the runs that hide them.
  [/^Hầu hết giáo án khác cần chạy từ (\d) buổi mỗi tuần$/, (i, s, runs) => {
    const more = suggestFmPlan({ ...i, runsPerWeek: FM_SUGGEST.minRuns, consistentWeeks: '6+' });
    return i.runsPerWeek < Number(runs) && Number(runs) === FM_SUGGEST.minRuns && s.offered.length === 1
      && (['2Q', 'cycle4', 'cycle5'] as const).every((id) => why(s, id) === 'conditions' && why(more, id) !== 'conditions');
  }],
  // The plan is hidden, and steadier weeks alone meet its conditions.
  [/^Chưa chạy đều đủ lâu cho giáo án "(.+)"$/, (i, s, plan) => why(s, idOf(plan)) === 'conditions' && why(suggestFmPlan({ ...i, consistentWeeks: '6+' }), idOf(plan)) !== 'conditions'],
  // The plan is hidden, and more km alone brings it on the screen.
  [/^Số km hiện tại chưa đủ cho giáo án "(.+)"$/, (i, s, plan) => why(s, idOf(plan)) === 'cannotFit' && suggestFmPlan({ ...i, currentKmPerWeek: i.currentKmPerWeek * 1.5 }).offered.some(({ id }) => id === idOf(plan))],
];

it('every reason of a suggested plan is true for the runner who reads it (A17)', () => {
  const seen = new Set<RegExp>();
  const wrong = runners.flatMap((i) => {
    const s = suggestFmPlan(i);
    const { reasons } = planOptions(s, i, t)[0];
    return (reasons.length ? reasons : ['(no reason)']).filter((text) => {
      const rule = TRUE_FOR.find(([pattern]) => pattern.test(text));
      if (rule) seen.add(rule[0]);
      return !rule?.[1](i, s, rule[0].exec(text)?.[1] ?? '');
    }).map((text) => `${i.currentKmPerWeek} km, ${i.runsPerWeek} runs, ${i.consistentWeeks} weeks, race ${i.raceDate}, VDOT ${i.vdot}: ${text}`);
  });
  expect(wrong).toEqual([]);
  expect(seen.size).toBe(TRUE_FOR.length); // the runners reach every text
}, 60_000);
