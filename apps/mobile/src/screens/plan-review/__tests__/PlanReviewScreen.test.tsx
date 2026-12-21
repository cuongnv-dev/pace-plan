import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { formatKm, mondayWeeks, sessionKm, weekSessionsKm, type PlanInput } from '@paceplan/core';
import { AccessibilityInfo } from 'react-native';

import { formatDuration } from '@/components';
import { getPendingResult, setPendingResult } from '@/data/pendingResult';
import { savePlan, saveProfile } from '@/data/planApi';
import { clearPlanDraft, getPlanDraft, patchPlanDraft } from '@/data/planDraft';
import { toIsoDate } from '@/i18n/isoDate';
import { track } from '@/monitoring/analytics';
import { planData } from '@/data/testData';
import { checkPlan } from '@/screens/plan-generating/generating.logic';

import PlanReviewScreen from '../PlanReviewScreen';

const mockRouter = { navigate: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), dismissAll: jest.fn(), canDismiss: jest.fn(() => true) };
const mockScreen = jest.fn<null, [{ options: object }]>(() => null);
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, Stack: { Screen: (props: { options: object }) => mockScreen(props) } }));
jest.mock('@/auth/SessionProvider', () => ({ useSession: () => ({ session: { user: { id: 'u1' } } }) }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));
jest.mock('@/monitoring/analytics', () => ({ track: jest.fn() }));
jest.mock('@/data/planApi', () => ({ savePlan: jest.fn(), saveProfile: jest.fn() }));
const save = jest.mocked(savePlan);
const saveP = jest.mocked(saveProfile);

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return toIsoDate(d);
};
const hm = (over: Partial<PlanInput> = {}): PlanInput => ({
  goal: 'HM', today: day(0), raceDate: day(126), goalTimeS: 6300, runsPerWeek: 4, longRunDay: 6,
  currentKmPerWeek: 40, longestRunKm: 15, vdot: 50, ...over,
});
const EMPTY = { displayName: null, birthYear: null, sex: null, weightKg: null, heightCm: null };
const RESULT = { distanceM: 5000, durationS: 1157, date: '2026-12-01' };
const FAILED = 'Không lưu được. Thử lại nhé.';
const NETWORK = 'Không có kết nối mạng. Kiểm tra mạng rồi thử lại.';
const draft = (input = hm(), over = {}) => patchPlanDraft({ input, checked: checkPlan(input), personal: EMPTY, firstResult: null, ...over });
const create = () => screen.getByRole('button', { name: 'Lưu giáo án' });
const edit = () => screen.getByRole('button', { name: 'Sửa thông tin' });
const tick = () => fireEvent.press(screen.getByRole('checkbox'));
/** Taps within one render, without waiting for the save as fireEvent.press does. */
const tapCreate = (times = 1) =>
  act(async () => {
    const target = create();
    for (let i = 0; i < times; i++) void fireEvent.press(target);
  });
/** A save that stays open until `finish`. */
const pending = () => {
  let finish: (v: Awaited<ReturnType<typeof savePlan>>) => void = () => {};
  save.mockReturnValueOnce(new Promise((r) => (finish = r)));
  return (v: Awaited<ReturnType<typeof savePlan>>) => act(async () => finish(v));
};

beforeEach(() => {
  jest.clearAllMocks();
  clearPlanDraft();
  setPendingResult(null);
  mockPlanData = { status: 'ready', data: planData({ vdot: 50 }), reload: jest.fn(async () => {}) };
  save.mockResolvedValue({ ok: true, planId: 9 });
  saveP.mockResolvedValue({ ok: true });
});

describe('PlanReviewScreen: what it shows', () => {
  it('the peak is the largest week of sessions, not the planned peak (D5k)', async () => {
    const input = hm({ runsPerWeek: 3, currentKmPerWeek: 60, longestRunKm: 18 });
    draft(input);
    const { plan } = checkPlan(input);
    const calendar = mondayWeeks(plan);
    const peak = Math.max(...calendar.map(weekSessionsKm));
    expect(peak).toBeLessThan(plan.peakKm);
    await render(<PlanReviewScreen />);
    expect(screen.getByRole('header', { name: 'Xem lại giáo án' })).toBeOnTheScreen();
    const longest = formatKm(Math.round(Math.max(...plan.weeks.flatMap((w) => w.sessions).filter((s) => s.kind !== 'race').map(sessionKm)) * 10) * 100);
    expect(screen.getByText(`${calendar.length} tuần lịch · cao nhất ${peak} km/tuần · chạy dài nhất ${longest} km`)).toBeOnTheScreen();
    expect(screen.getByText('Sách của Jack Daniels khuyên chạy từ 5 buổi mỗi tuần.')).toBeOnTheScreen();
  });

  it('an unrealistic goal shows the suggested time', async () => {
    const input = hm({ goalTimeS: 4800 });
    draft(input);
    const time = formatDuration(checkPlan(input).goal.suggestedTimeS as number);
    await render(<PlanReviewScreen />);
    expect(screen.getByText(`Mục tiêu khó đạt. Gợi ý: ${time}`)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Mục tiêu khó đạt\. Gợi ý: \d giờ( \d+ phút)?( \d+ giây)?$/)).toBeOnTheScreen();
  });

  it('an FM Basic plan shows its name', async () => {
    draft(hm({ goal: 'FM', goalTimeS: 14400, currentKmPerWeek: 30, fmPlan: 'basic' }));
    await render(<PlanReviewScreen />);
    expect(screen.getByText('Cơ bản')).toBeOnTheScreen();
    expect(screen.getByText('Số km mỗi tuần hiện tại còn thấp so với cự ly này.')).toBeOnTheScreen();
  });

  it('an FM plan with a full week of two runs says so', async () => {
    const line = 'Có đợt 7 ngày chỉ có 2 buổi, vì hai bài chính đã chiếm gần hết số km của 7 ngày đó.';
    draft(hm({ goal: 'FM', goalTimeS: 14400, raceDate: day(84), runsPerWeek: 6, currentKmPerWeek: 50, longestRunKm: 20, fmPlan: '2Q' }));
    await render(<PlanReviewScreen />);
    expect(screen.getByText(line)).toBeOnTheScreen();
  });

  it('without a checked plan it replaces to the start of the flow', async () => {
    patchPlanDraft({ input: hm() });
    await render(<PlanReviewScreen />);
    expect(mockRouter.replace).toHaveBeenCalledWith('/create-plan');
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});

describe('PlanReviewScreen: saving', () => {
  it('"Lưu giáo án" is disabled until the disclaimer is ticked', async () => {
    draft();
    await render(<PlanReviewScreen />);
    expect(screen.getByRole('checkbox', { name: /^Tôi hiểu giáo án chỉ mang tính tham khảo/ })).not.toBeChecked();
    expect(create()).toBeDisabled();
    await fireEvent.press(create());
    expect(save).not.toHaveBeenCalled();
    await tick();
    expect(screen.getByRole('checkbox')).toBeChecked();
    expect(create()).toBeEnabled();
    await tick();
    expect(create()).toBeDisabled();
  });

  it('saves the profile, then the plan, then clears the flow and opens Today', async () => {
    setPendingResult(RESULT);
    const personal = { ...EMPTY, displayName: 'Lan' };
    draft(hm(), { personal, firstResult: RESULT });
    const { input, checked } = getPlanDraft();
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(saveP).toHaveBeenCalledWith('u1', { displayName: 'Lan' });
    expect(save).toHaveBeenCalledWith({ userId: 'u1', input, plan: checked?.plan, firstResult: RESULT });
    expect(mockPlanData.reload.mock.calls).toEqual([[{ saved: true }]]);
    const order = [saveP, save, mockPlanData.reload, mockRouter.dismissAll, mockRouter.replace].map((f) => (f as jest.Mock).mock.invocationCallOrder[0]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(mockRouter.replace.mock.calls).toEqual([['/today']]);
    expect(getPlanDraft()).toEqual({});
    expect(getPendingResult()).toBeNull();
  });

  it('with no personal field and no stored profile, saves no profile', async () => {
    draft();
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(saveP).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('emptied fields of a stored profile are saved, so they are really removed', async () => {
    mockPlanData.data = planData({ vdot: 50, profile: { ...EMPTY, displayName: 'Lan' } });
    draft();
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(saveP).toHaveBeenCalledWith('u1', { displayName: null });
  });

  it('a field changed on another phone since the form was opened is not sent (A32)', async () => {
    const opened = { ...EMPTY, displayName: 'Lan', weightKg: 60 };
    mockPlanData.data = planData({ vdot: 50, profile: { ...opened, weightKg: 58 } });
    draft(hm(), { personal: { ...opened, heightCm: 165 }, profileKnown: opened });
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(saveP.mock.calls).toEqual([['u1', { heightCm: 165 }]]);
  });

  it('fields emptied after a failed try that had stored them are saved again, so they are really removed', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network', firstResultSaved: false });
    draft(hm(), { personal: { ...EMPTY, weightKg: 62 } });
    const first = await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    await first.unmount();
    draft();
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(saveP).toHaveBeenLastCalledWith('u1', { weightKg: null });
  });

  it('a failed profile save shows the error and stops before the plan', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    saveP.mockResolvedValueOnce({ ok: false, error: 'failed' });
    draft(hm(), { personal: { ...EMPTY, displayName: 'Lan' } });
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith(FAILED);
    expect(save).not.toHaveBeenCalled();
    expect(create()).toBeEnabled();
  });

  it('a profile save that lost its answer reloads, and fields emptied before the retry are still removed', async () => {
    mockPlanData.reload.mockImplementation(async () => {
      mockPlanData = { ...mockPlanData, status: 'error', data: null };
    });
    saveP.mockResolvedValueOnce({ ok: false, error: 'network' });
    draft(hm(), { personal: { ...EMPTY, weightKg: 62 } });
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(screen.getByText(NETWORK)).toBeOnTheScreen();
    expect(mockPlanData.reload.mock.calls).toEqual([[]]);
    patchPlanDraft({ personal: EMPTY });
    await fireEvent.press(create());
    expect(saveP).toHaveBeenLastCalledWith('u1', { weightKg: null });
  });

  it('the plan failing after the first result was stored: the retry sends no first result, even when the reload failed (Review Focus 4)', async () => {
    mockPlanData.reload.mockImplementation(async () => {
      mockPlanData = { ...mockPlanData, status: 'error', data: null };
    });
    save.mockResolvedValueOnce({ ok: false, error: 'network', firstResultSaved: true });
    draft(hm(), { firstResult: RESULT });
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(screen.getByText(NETWORK)).toBeOnTheScreen();
    expect(mockPlanData.reload.mock.calls).toEqual([[{ saved: true }]]);
    await fireEvent.press(create());
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1][0]).toMatchObject({ firstResult: null });
    expect(mockRouter.replace).toHaveBeenCalledWith('/today');
  });

  it.each([
    ['works', async () => {}],
    ['fails too', async () => { mockPlanData = { ...mockPlanData, status: 'error', data: null }; }],
  ])('the plan failing after the profile was stored: it reloads once, so Profile is not old, and the retry works when the reload %s', async (_n, reload) => {
    mockPlanData.reload.mockImplementation(reload);
    save.mockResolvedValueOnce({ ok: false, error: 'network', firstResultSaved: false });
    const personal = { ...EMPTY, weightKg: 70 };
    draft(hm(), { personal });
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(mockPlanData.reload.mock.calls).toEqual([[{ saved: true }]]);
    expect(screen.getByText(NETWORK)).toBeOnTheScreen();
    expect(screen.getByRole('checkbox')).toBeChecked();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    await fireEvent.press(create());
    expect(saveP.mock.calls).toEqual([['u1', { weightKg: 70 }]]); // stored: the retry does not send it again
    expect(save).toHaveBeenCalledTimes(2);
    expect(mockRouter.replace.mock.calls).toEqual([['/today']]);
  });

  it.each<['network' | 'failed']>([['network'], ['failed']])('leaving after a failed save (%s) reloads: the plan may be stored (A28)', async (error) => {
    save.mockResolvedValueOnce({ ok: false, error, firstResultSaved: false });
    draft();
    const view = await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(mockPlanData.reload).not.toHaveBeenCalled();
    await view.unmount();
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
  });

  it('leaving after the retry worked, or without saving, does not reload again', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network', firstResultSaved: false });
    draft();
    const view = await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    await fireEvent.press(create());
    await view.unmount();
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1); // the save's own
    draft();
    const untouched = await render(<PlanReviewScreen />);
    await untouched.unmount();
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
  });

  it('a first result corrected after a save without an answer names the one that was tried (A67)', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network', firstResultSaved: false });
    draft(hm(), { firstResult: RESULT });
    const view = await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(save.mock.calls[0][0].tried).toBeUndefined();
    await view.unmount();
    const corrected = { ...RESULT, durationS: 1200 };
    draft(hm(), { firstResult: corrected });
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(save.mock.calls[1][0]).toMatchObject({ firstResult: corrected, tried: [RESULT] });
  });

  it.each([
    ['the plan had no answer', { error: 'network', firstResultSaved: true }, true],
    ['the first result had no answer, so no plan was sent', { error: 'network', firstResultSaved: false }, false],
    ['the plan had an error for an answer, as a 504 is', { error: 'failed', firstResultSaved: true }, true],
  ] as const)('%s: the retry says whether a plan may be stored', async (_name, res, planTried) => {
    save.mockResolvedValueOnce({ ok: false, ...res });
    draft(hm(), { firstResult: RESULT });
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    await fireEvent.press(create());
    expect(save.mock.calls.map(([args]) => args.planTried ?? false)).toEqual([false, planTried]);
  });

  it('counts one plan_created, only for the save that worked (Review Focus 3)', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network', firstResultSaved: false });
    draft();
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(track).not.toHaveBeenCalled();
    await fireEvent.press(create());
    expect(jest.mocked(track).mock.calls).toEqual([['plan_created']]);
  });

  it('the plan failing with nothing stored does not reload', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network', firstResultSaved: false });
    draft();
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(screen.getByText(NETWORK)).toBeOnTheScreen();
    expect(mockPlanData.reload).not.toHaveBeenCalled();
  });

  it('a double tap saves once; both buttons and the swipe back are off while saving', async () => {
    const finish = pending();
    draft();
    await render(<PlanReviewScreen />);
    await tick();
    expect(mockScreen.mock.lastCall?.[0].options).toEqual({ gestureEnabled: true });
    await tapCreate(2);
    expect(save).toHaveBeenCalledTimes(1);
    expect(create()).toBeDisabled();
    expect(create()).toBeBusy();
    expect(edit()).toBeDisabled();
    expect(mockScreen.mock.lastCall?.[0].options).toEqual({ gestureEnabled: false });
    await finish({ ok: false, error: 'failed', firstResultSaved: false });
    expect(create()).toBeEnabled();
    expect(edit()).toBeEnabled();
  });

  it.each([
    ['succeeds', { ok: true, planId: 9 }],
    ['fails', { ok: false, error: 'failed', firstResultSaved: false }],
  ] as const)('a save that %s after the screen is gone does not throw', async (_n, res) => {
    const finish = pending();
    draft();
    const view = await render(<PlanReviewScreen />);
    await tick();
    await tapCreate();
    await view.unmount();
    expect(save).toHaveBeenCalledTimes(1);
    await finish(res);
    expect(getPlanDraft().checked === undefined).toBe(res.ok);
  });

  it('signed out while saving: nothing of the next account is touched', async () => {
    const finish = pending();
    draft();
    const view = await render(<PlanReviewScreen />);
    await tick();
    await tapCreate();
    await view.unmount();
    clearPlanDraft();
    setPendingResult(RESULT);
    await finish({ ok: true, planId: 9 });
    expect(getPendingResult()).toEqual(RESULT);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('signed out while the profile is being saved: the plan is not saved', async () => {
    saveP.mockImplementationOnce(async () => {
      clearPlanDraft();
      return { ok: true };
    });
    draft(hm(), { personal: { ...EMPTY, displayName: 'Lan' } });
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(save).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('a draft cleared before the tap is never saved', async () => {
    draft();
    await render(<PlanReviewScreen />);
    await tick();
    clearPlanDraft();
    await fireEvent.press(create());
    expect(save).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith('/create-plan');
  });

  it('a plan checked yesterday is generated again instead of saved', async () => {
    draft(hm({ today: day(-1) }));
    await render(<PlanReviewScreen />);
    await tick();
    await fireEvent.press(create());
    expect(save).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith('/create-plan/generating');
  });

  it('"Sửa thông tin" goes back to the first step and keeps the draft', async () => {
    draft();
    await render(<PlanReviewScreen />);
    await fireEvent.press(edit());
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/create-plan');
    expect(getPlanDraft().input).toBeDefined();
  });

  it('"Lưu ý sức khỏe" opens the health note', async () => {
    draft();
    await render(<PlanReviewScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu ý sức khỏe' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/page/health');
  });
});
