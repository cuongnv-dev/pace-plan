import { fireEvent, render, screen, within } from '@testing-library/react-native';
import type { PlanInput } from '@paceplan/core';

import { clearPlanDraft, getPlanDraft, patchPlanDraft } from '@/data/planDraft';
import { toIsoDate } from '@/i18n/isoDate';

import PlanChoiceScreen from '../PlanChoiceScreen';

const mockRouter = { navigate: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return toIsoDate(d);
};
const fm = (over: Partial<PlanInput> = {}): PlanInput => ({
  goal: 'FM', today: day(0), raceDate: day(126), goalTimeS: 3 * 3600 + 45 * 60, runsPerWeek: 6, longRunDay: 6,
  currentKmPerWeek: 80, longestRunKm: 30, longestRunMin: 150, vdot: 50,
  fastWorkouts6w: true, consistentWeeks: '6+', ...over,
});
const TWO_Q = 'Hai buổi chính mỗi tuần';
const names = () => screen.getAllByRole('radio').map((r) => within(r).getAllByText(/./)[0].props.children);
const card = (name: string) => screen.getAllByRole('radio').find((r) => within(r).queryByText(name)) ?? (() => { throw new Error(name); })();
const checked = () => screen.getAllByRole('radio').filter((r) => r.props.accessibilityState?.checked).map((r) => within(r).getAllByText(/./)[0].props.children);

beforeEach(() => {
  jest.clearAllMocks();
  clearPlanDraft();
});

describe('PlanChoiceScreen', () => {
  it('offers the suggested plan first, tagged and checked, and hides plans whose conditions fail', async () => {
    patchPlanDraft({ input: fm() });
    await render(<PlanChoiceScreen />);
    expect(names()).toEqual([TWO_Q, 'Cơ bản', 'Chu kỳ 4 tuần', 'Chu kỳ 5 tuần']);
    expect(checked()).toEqual([TWO_Q]);
    expect(within(card(TWO_Q)).getByText('Gợi ý cho bạn')).toBeOnTheScreen();
    expect(screen.queryByText('12 tuần cuối')).toBeNull();
    expect(screen.getByLabelText('Chọn giáo án')).toBeOnTheScreen();
  });

  it('shows the reasons of the suggested plan and why the others are not the main choice', async () => {
    patchPlanDraft({ input: fm() });
    await render(<PlanChoiceScreen />);
    expect(within(card(TWO_Q)).getByText('Chạy 6 buổi mỗi tuần')).toBeOnTheScreen();
    expect(within(card(TWO_Q)).getByText('Đã chạy đều từ 4 tuần trở lên')).toBeOnTheScreen();
    expect(within(card('Cơ bản')).getByText('Với nền tập hiện tại, "Hai buổi chính mỗi tuần" hợp hơn.')).toBeOnTheScreen();
    expect(within(card('Chu kỳ 4 tuần')).getByText('Còn 18 tuần đến ngày đua nên "Hai buổi chính mỗi tuần" hợp hơn.')).toBeOnTheScreen();
  });

  it('shows the size on every card, not only the suggested one', async () => {
    patchPlanDraft({ input: fm() });
    await render(<PlanChoiceScreen />);
    for (const name of [TWO_Q, 'Cơ bản', 'Chu kỳ 4 tuần', 'Chu kỳ 5 tuần']) {
      expect(within(card(name)).getByText(/^Tổng [\d.]+ km · tuần cao nhất \d+ km$/)).toBeOnTheScreen();
      expect(within(card(name)).getByText(/^Bài dài nhất [\d,]+ km$/)).toBeOnTheScreen();
    }
  });

  it('suggests Cơ bản when there were no fast workouts, and the others say why', async () => {
    patchPlanDraft({ input: fm({ fastWorkouts6w: false }) });
    await render(<PlanChoiceScreen />);
    expect(checked()).toEqual(['Cơ bản']);
    expect(within(card(TWO_Q)).getByText('6 tuần qua bạn chưa tập chạy nhanh nên giáo án này có thể nặng.')).toBeOnTheScreen();
    expect(within(card('Cơ bản')).getByText('6 tuần qua chưa tập chạy nhanh')).toBeOnTheScreen();
  });

  it('suggests Chu kỳ 4 tuần to a runner steady for 4-5 weeks, 18 weeks to race', async () => {
    patchPlanDraft({ input: fm({ consistentWeeks: '4-5' }) });
    await render(<PlanChoiceScreen />);
    expect(checked()).toEqual(['Chu kỳ 4 tuần']);
    expect(within(card('Chu kỳ 4 tuần')).getByText('Đã chạy đều từ 4 tuần trở lên')).toBeOnTheScreen();
    expect(within(card('Chu kỳ 5 tuần')).getByText('Với nền tập hiện tại, "Chu kỳ 4 tuần" hợp hơn.')).toBeOnTheScreen();
  });

  it('warns on the cards whose plan has a full week of two runs, the suggested one too', async () => {
    patchPlanDraft({ input: fm({ raceDate: day(84), currentKmPerWeek: 50, longestRunKm: 20, longestRunMin: undefined }) });
    await render(<PlanChoiceScreen />);
    const line = 'Có đợt 7 ngày chỉ có 2 buổi, vì hai bài chính đã chiếm gần hết số km của 7 ngày đó.';
    expect(checked()).toEqual([TWO_Q]);
    expect(within(card(TWO_Q)).getByText(line)).toBeOnTheScreen();
    expect(within(card('Cơ bản')).queryByText(line)).toBeNull();
  });

  it('writes the weekly km with a decimal comma in the reasons', async () => {
    patchPlanDraft({ input: fm({ currentKmPerWeek: 32.5, longestRunKm: 20, longestRunMin: undefined }) });
    await render(<PlanChoiceScreen />);
    expect(within(card('Cơ bản')).getByText('Đang chạy 32,5 km mỗi tuần')).toBeOnTheScreen();
  });

  it('picking another plan and continuing stores it and goes to generating', async () => {
    patchPlanDraft({ input: fm() });
    await render(<PlanChoiceScreen />);
    await fireEvent.press(within(card('Cơ bản')).getByText('Cơ bản'));
    expect(checked()).toEqual(['Cơ bản']);
    expect(getPlanDraft().input?.fmPlan).toBe('basic'); // kept at once: going back before "Tiếp tục" loses nothing
    await fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(getPlanDraft().input?.fmPlan).toBe('basic');
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan/generating');
  });

  it('keeps the plan chosen before when the runner comes back and it is still offered', async () => {
    patchPlanDraft({ input: fm({ fmPlan: 'cycle5' }) });
    await render(<PlanChoiceScreen />);
    expect(checked()).toEqual(['Chu kỳ 5 tuần']);
  });

  it('falls back to the suggested plan when the earlier choice is no longer offered', async () => {
    patchPlanDraft({ input: fm({ fmPlan: 'final12' }) });
    await render(<PlanChoiceScreen />);
    expect(checked()).toEqual([TWO_Q]);
  });

  it('keeps showing the plans after a later step clears the draft', async () => {
    patchPlanDraft({ input: fm() });
    await render(<PlanChoiceScreen />);
    clearPlanDraft();
    await fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
  });

  it.each([['no draft', undefined], ['an HM plan', fm({ goal: 'HM' })]])('with %s it replaces to the start of the flow', async (_n, input) => {
    patchPlanDraft({ input });
    await render(<PlanChoiceScreen />);
    expect(mockRouter.replace).toHaveBeenCalledWith('/create-plan');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });
});
