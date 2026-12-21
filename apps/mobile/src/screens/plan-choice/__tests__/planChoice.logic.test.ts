import type { FmPlanId, FmSuggestion, PlanInput, SuggestReason } from '@paceplan/core';
import i18n from '@/i18n';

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

  it.each([
    ['conditions', 'Các giáo án khác cần chạy từ 5 buổi mỗi tuần hoặc chạy đều lâu hơn'],
    ['cannotFit', 'Hợp với số km hiện tại của bạn'], // more runs or steadier weeks would change nothing
  ] as const)('Basic as the fallback, 2Q hidden by %s: the reason is the real one (A17)', (why, text) => {
    const s: FmSuggestion = { default: 'basic', pickedBy: 'fallback', offered: [{ id: 'basic', reasons: ['fallback'], volume }], hidden: [{ id: '2Q', why }] };
    expect(planOptions(s, input, t)[0].reasons).toEqual([text]);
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
