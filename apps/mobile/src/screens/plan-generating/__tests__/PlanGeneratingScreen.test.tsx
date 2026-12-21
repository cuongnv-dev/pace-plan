import { act, render, screen } from '@testing-library/react-native';
import { mondayWeeks, type PlanInput } from '@paceplan/core';
import { AccessibilityInfo } from 'react-native';

import { clearPlanDraft, getPlanDraft, patchPlanDraft } from '@/data/planDraft';
import { toIsoDate } from '@/i18n/isoDate';

import PlanGeneratingScreen from '../PlanGeneratingScreen';

const mockRouter = { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return toIsoDate(d);
};
const input = (over: Partial<PlanInput> = {}): PlanInput => ({
  goal: 'HM', today: day(0), raceDate: day(126), goalTimeS: 6300, runsPerWeek: 4, longRunDay: 6,
  currentKmPerWeek: 40, longestRunKm: 15, vdot: 47.3, ...over,
});
const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const done = () => screen.queryAllByLabelText(/./).filter((r) => r.props.accessibilityValue?.text === 'Xong');

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  clearPlanDraft();
});
afterEach(() => jest.useRealTimers());

describe('PlanGeneratingScreen', () => {
  it('shows one more step each second and goes to the review after the fifth', async () => {
    patchPlanDraft({ input: input() });
    await render(<PlanGeneratingScreen />);
    expect(screen.getByRole('header', { name: 'Đang tạo giáo án' })).toBeOnTheScreen();
    expect(done()).toHaveLength(0);
    expect(screen.queryByText('Xếp khối lượng từng tuần')).toBeNull();
    await wait(4999);
    expect(done()).toHaveLength(4);
    expect(screen.getByText('Kiểm tra mục tiêu và mức an toàn')).toBeOnTheScreen();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    await wait(1);
    expect(done()).toHaveLength(5);
    expect(mockRouter.replace.mock.calls).toEqual([['/create-plan/review']]);
    await wait(5000);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  });

  it("the steps show the draft's VDOT and the plan's weeks", async () => {
    patchPlanDraft({ input: input() });
    await render(<PlanGeneratingScreen />);
    await wait(1000);
    const plan = getPlanDraft().checked?.plan;
    const weeks = plan && mondayWeeks(plan).length;
    expect(weeks).toBeGreaterThan(12);
    expect(screen.getByText('Tính pace 5 vùng từ VDOT 47,3')).toBeOnTheScreen();
    expect(screen.getByText(`Chia ${weeks} tuần lịch theo khung giáo án`)).toBeOnTheScreen();
  });

  it('leaving after 2 seconds cancels it: no timer, no navigation', async () => {
    const started = jest.spyOn(globalThis, 'setInterval');
    const cleared = jest.spyOn(globalThis, 'clearInterval');
    patchPlanDraft({ input: input() });
    const view = await render(<PlanGeneratingScreen />);
    await wait(2000);
    await view.unmount();
    expect(started).toHaveBeenCalledTimes(1);
    expect(cleared).toHaveBeenCalledWith(started.mock.results[0].value);
    await wait(5000);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('announces the start and the end', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    patchPlanDraft({ input: input() });
    await render(<PlanGeneratingScreen />);
    expect(announce.mock.calls).toEqual([['Đang tạo giáo án']]);
    await wait(5000);
    expect(announce).toHaveBeenLastCalledWith('Đã xong. Xem lại giáo án trước khi lưu.');
  });

  it.each([[false], [true]])('with Reduce Motion %s the spinner animates only when it is off', async (reduced) => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(reduced);
    patchPlanDraft({ input: input() });
    await render(<PlanGeneratingScreen />);
    expect(screen.getByTestId('step-spinner').props.animating).toBe(!reduced);
  });

  it.each([[false, 1, 3], [true, 0, 2]])('with Reduce Motion %s the logo lights %i bars at the start and %i after two steps', async (reduced, start, later) => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(reduced);
    patchPlanDraft({ input: input() });
    await render(<PlanGeneratingScreen />);
    const lit = () => screen.queryAllByTestId('pace-bar-fill', { includeHiddenElements: true });
    expect(lit()).toHaveLength(start);
    await wait(2000);
    expect(lit()).toHaveLength(later);
  });

  it('an input typed yesterday is refreshed to today and stored with its plan', async () => {
    patchPlanDraft({ input: input({ today: day(-1) }) });
    await render(<PlanGeneratingScreen />);
    expect(getPlanDraft().input?.today).toBe(day(0));
    expect(getPlanDraft().checked?.plan.raceDate).toBe(day(126));
  });

  it('with no input it goes back to the start of the flow, the goal step that is there (B21)', async () => {
    await render(<PlanGeneratingScreen />);
    await wait(6000);
    expect(mockRouter.dismissTo.mock.calls).toEqual([['/create-plan']]);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('an input that became invalid overnight goes back to the form', async () => {
    patchPlanDraft({ input: input({ today: day(-1), raceDate: day(83) }) });
    await render(<PlanGeneratingScreen />);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/create-plan');
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(getPlanDraft().checked).toBeUndefined();
  });

  it('a chosen FM plan no longer offered after midnight goes back to the plan choice', async () => {
    // Final 18 needs 125 km a week: never offered to this runner.
    const fm = input({ goal: 'FM', goalTimeS: 13500, today: day(-1), runsPerWeek: 5, currentKmPerWeek: 60, longestRunKm: 25, fastWorkouts6w: true, consistentWeeks: '6+', fmPlan: 'final18' });
    patchPlanDraft({ input: fm });
    await render(<PlanGeneratingScreen />);
    expect(mockRouter.replace).toHaveBeenCalledWith('/create-plan/plans');
    expect(getPlanDraft().input).toMatchObject({ today: day(0) });
    expect(getPlanDraft().input).not.toHaveProperty('fmPlan');
  });
});
