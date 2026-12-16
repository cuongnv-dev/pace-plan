import { checkMinimums, type GoalLabel, type MinimumCheck, type Plan, type PlanWarning } from '@paceplan/core';

import i18n from '@/i18n';

import { reviewView } from '../planReview.logic';

// Typecheck fails when core gains a code that is not listed here; the test then needs a text for it.
const WARN: Record<MinimumCheck['warn'][number], true> = { lowKm: true, lowPeak: true, shortLongRun: true, threeRuns: true, hmFewRuns: true, hmNoPhaseI: true };
const PLAN_WARN: Record<PlanWarning, true> = { mOverCap: true };
const GOALS: Record<GoalLabel, string> = {
  conservative: 'Mục tiêu an toàn, có thể còn thấp',
  achievable: 'Mục tiêu khả thi',
  ambitious: 'Mục tiêu tham vọng',
  unrealistic: 'Mục tiêu khó đạt. Gợi ý: 1:40:00',
};
const t = i18n.t.bind(i18n);
const plan: Plan = { goal: 'HM', raceDate: '2027-04-21', weeks: [], peakKm: 64, maxLongRunKm: 17.5 };
const none: ReturnType<typeof checkMinimums> = { block: [], warn: [], finishGoal: false, fmOverPredicts: false };

describe('reviewView', () => {
  it.each(Object.entries(GOALS) as [GoalLabel, string][])('%s reads "%s"', (label, text) => {
    expect(reviewView({ plan, goal: { label, suggestedTimeS: 5999.7 }, minimums: none }, t).goal).toBe(text);
  });

  it('gives one line per warning, each with a text', () => {
    const minimums = { block: [], warn: Object.keys(WARN) as MinimumCheck['warn'], finishGoal: true, fmOverPredicts: true };
    const { warnings } = reviewView({ plan: { ...plan, warnings: Object.keys(PLAN_WARN) as PlanWarning[] }, goal: { label: 'achievable' }, minimums }, t);
    expect(warnings).toHaveLength(9);
    expect(new Set(warnings).size).toBe(9);
    for (const w of warnings) expect(w).not.toMatch(/planReview|\{\{/);
  });

  it('the longest run counts quality sessions, not the race', () => {
    const run = (kind: 'long' | 'quality' | 'race', m: number) => ({ date: '2027-01-04', kind, steps: [{ zone: 'E' as const, distanceM: m }] });
    const sessions = [run('long', 18_000), run('quality', 25_460), run('race', 42_195)];
    const week = { index: 1, phase: 'I' as const, start: '2027-01-04', days: 7, km: 50, recovery: false, taper: false, sessions };
    const { summary } = reviewView({ plan: { ...plan, raceDate: '2027-01-10', weeks: [week] }, goal: { label: 'achievable' }, minimums: none }, t);
    expect(summary).toBe('1 tuần · đỉnh 43 km/tuần · chạy dài nhất 25,5 km');
  });

  it('an HM plan has no plan name and no warning when nothing is wrong', () => {
    expect(reviewView({ plan, goal: { label: 'achievable' }, minimums: none }, t)).toMatchObject({ name: null, warnings: [] });
  });
});
