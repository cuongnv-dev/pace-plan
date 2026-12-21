import { formatPace, pacesForVdot } from '@paceplan/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, ScrollView } from 'react-native';

import { getPendingResult, setPendingResult } from '@/data/pendingResult';
import { planData } from '@/data/testData';
import type { PlanData, VdotEntry } from '@/data/planApi';
import { clearTried } from '@/data/triedResults';
import { correctVdot, removeVdot, saveVdot } from '@/data/vdotApi';
import { toIsoDate } from '@/i18n/isoDate';
import { track } from '@/monitoring/analytics';

import NewResultScreen from '../NewResultScreen';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
const mockRouter = { back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), canGoBack: jest.fn(() => true) };
const mockScreen = jest.fn<null, [{ options: object }]>(() => null);
let mockParams: { distance?: string; date?: string; edit?: string };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useCanGoBack: () => mockRouter.canGoBack(),
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: (props: { options: object }) => mockScreen(props) },
}));
jest.mock('@/auth/SessionProvider', () => ({ useSession: () => ({ session: { user: { id: 'u1' } } }) }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));
jest.mock('@/monitoring/analytics', () => ({ track: jest.fn() }));
jest.mock('@/data/vdotApi', () => ({ saveVdot: jest.fn(), correctVdot: jest.fn(), removeVdot: jest.fn() }));
const save = jest.mocked(saveVdot);
const correct = jest.mocked(correctVdot);
const remove = jest.mocked(removeVdot);

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return toIsoDate(d);
};
/** VDOT 50, applied `daysAgo` days ago from a result of the same day. */
const current = (daysAgo: number) => {
  const date = day(-daysAgo);
  const result = { id: 1, distanceM: 5000, durationS: 1196, date, badConditions: false };
  mockPlanData = { status: 'ready', data: planData({ vdot: 50, vdotHistory: [{ id: 1, vdot: 50, appliedOn: date, result }] }), reload: jest.fn(async () => {}) };
};

// 5K times and their VDOT.
const T51_3 = '19:30';
const AGING = 'Kết quả đã hơn 6 tuần nên pace có thể không còn đúng.';
const T54 = '18:39';
const T47_5 = '20:49';
const UPDATE = 'Cập nhật VDOT';
const NETWORK = 'Không có kết nối mạng. Kiểm tra mạng rồi thử lại.';
const button = (name: string) => screen.getByRole('button', { name });
const type = (time: string) => fireEvent.changeText(screen.getByLabelText('Thời gian'), time);
const tickBadConditions = () => fireEvent.press(screen.getByRole('checkbox', { name: 'Điều kiện xấu (nóng, dốc, gió, ốm)' }));
const calculate = async (time: string) => {
  await render(<NewResultScreen />);
  await type(time);
  await fireEvent.press(button('Tính'));
};
/** Taps within one render, without waiting for the save as fireEvent.press does. */
const tapUpdate = (times = 1) =>
  act(async () => {
    const target = button(UPDATE);
    for (let i = 0; i < times; i++) void fireEvent.press(target);
  });
const pending = () => {
  let finish: (v: Awaited<ReturnType<typeof saveVdot>>) => void = () => {};
  save.mockReturnValueOnce(new Promise((r) => (finish = r)));
  return (v: Awaited<ReturnType<typeof saveVdot>>) => act(async () => finish(v));
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRouter.canGoBack.mockReturnValue(true);
  clearTried();
  mockParams = {};
  current(30);
  save.mockResolvedValue({ ok: true });
  correct.mockResolvedValue({ ok: true });
  remove.mockResolvedValue({ ok: true });
});

describe('NewResultScreen: the proposal', () => {
  it('a higher result proposes its VDOT with the new paces, and saves nothing yet', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await calculate(T51_3);
    expect(screen.getByRole('header', { name: 'VDOT từ 50,0 lên 51,3' })).toBeOnTheScreen();
    expect(screen.getByText('VDOT của kết quả này: 51,3 (ước tính)')).toBeOnTheScreen();
    expect(screen.getByText(formatPace(pacesForVdot(51.3).T))).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/^VDOT từ 50,0 lên 51,3\. /));
    expect(screen.getByRole('header', { name: 'VDOT từ 50,0 lên 51,3' })).toHaveTextContent('VDOT 50,0 → 51,3');
    // The last button stays in its place: a second tap on it must not land on another one (A37).
    expect(button('Tính')).toBeDisabled();
    expect(screen.getAllByRole('button').slice(-3)).toEqual([UPDATE, 'Giữ VDOT cũ', 'Tính'].map(button));
    expect(save).not.toHaveBeenCalled();
  });

  it('a capped raise shows the paces it would apply, not those of the result', async () => {
    await calculate(T54);
    expect(screen.getByText(formatPace(pacesForVdot(52).T))).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Pace theo vùng' })).toBeOnTheScreen();
  });

  it('too soon after the last change: the paces of the result, only "Đóng", and nothing is written', async () => {
    current(5);
    await calculate(T54);
    expect(screen.getByRole('header', { name: 'Giữ VDOT 50,0' })).toBeOnTheScreen();
    expect(screen.getByText(formatPace(pacesForVdot(54).T))).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Pace theo kết quả này (VDOT 54,0), chưa áp dụng' })).toBeOnTheScreen(); // not the runner's own (A8)
    expect(screen.queryByRole('button', { name: UPDATE })).toBeNull();
    await fireEvent.press(button('Đóng'));
    expect(save).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('a result over 6 weeks old still proposes, with the warning shown and announced (spec 7.2)', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    current(80);
    mockParams = { date: day(-50) };
    await calculate(T51_3);
    expect(screen.getByRole('header', { name: 'VDOT từ 50,0 lên 51,3' })).toBeOnTheScreen();
    expect(screen.getByText(AGING)).toBeOnTheScreen();
    expect(announce).toHaveBeenLastCalledWith(expect.stringContaining(AGING));
  });

  it('a result over 12 weeks old says so once, in the note', async () => {
    mockParams = { date: day(-90) };
    await calculate(T51_3);
    expect(screen.getByText(/không cũ quá 12 tuần/)).toBeOnTheScreen();
    expect(screen.queryByText(/Kết quả đã hơn/)).toBeNull();
  });

  it('scrolls to the proposal, its title in view', async () => {
    const scrollTo = jest.mocked(ScrollView.prototype.scrollTo);
    await calculate(T51_3);
    await fireEvent(screen.getByRole('header', { name: 'VDOT từ 50,0 lên 51,3' }), 'layout', { nativeEvent: { layout: { x: 0, y: 600, width: 300, height: 500 } } });
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 584, animated: false }); // a gap of space.md above the title
  });

  it('a lower result in bad conditions does not count', async () => {
    await render(<NewResultScreen />);
    await type(T47_5);
    await tickBadConditions();
    await fireEvent.press(button('Tính'));
    expect(screen.getByText('Kết quả thấp hơn trong điều kiện xấu không làm giảm VDOT.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: UPDATE })).toBeNull();
  });

  it.each([
    ['the time', () => type('19:31')],
    ['the conditions', tickBadConditions],
  ])('editing %s removes the proposal and its buttons', async (_name, edit) => {
    await calculate(T51_3);
    await edit();
    expect(screen.queryByText(/→/)).toBeNull();
    expect(screen.queryByRole('button', { name: UPDATE })).toBeNull();
    expect(button('Tính')).toBeEnabled();
  });

  it('"Giữ VDOT cũ" goes back without saving; opened from a link it goes to Pace', async () => {
    await calculate(T51_3);
    await fireEvent.press(button('Giữ VDOT cũ'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    mockRouter.canGoBack.mockReturnValueOnce(false);
    await fireEvent.press(button('Giữ VDOT cũ'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/pace');
    expect(save).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });
});

describe('NewResultScreen: the form', () => {
  it('starts as 5K today, with "Tính" disabled', async () => {
    await render(<NewResultScreen />);
    expect(screen.getByRole('radio', { name: '5K' })).toBeChecked();
    expect(button('Tính')).toBeDisabled();
  });

  it.each(['ready', 'error'])('opened from a link (%s), with no screen below, "Đóng" goes to Pace (A82)', async (status) => {
    mockPlanData.status = status;
    const view = await render(<NewResultScreen />);
    expect(screen.queryByRole('button', { name: 'Đóng' })).toBeNull();
    await view.unmount();
    mockRouter.canGoBack.mockReturnValue(false);
    await render(<NewResultScreen />);
    await fireEvent.press(button('Đóng'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/pace');
  });

  it('a proposal has its own way out, so it brings no second "Đóng"', async () => {
    mockRouter.canGoBack.mockReturnValue(false);
    current(5);
    await calculate(T54);
    expect(screen.getAllByRole('button', { name: 'Đóng' })).toHaveLength(1);
  });

  it('a link with a distance and a date fills them in', async () => {
    const date = day(-4);
    mockParams = { distance: 'HM', date };
    await render(<NewResultScreen />);
    expect(screen.getByRole('radio', { name: 'Half marathon' })).toBeChecked();
    await type('1:30:00');
    await fireEvent.press(button('Tính'));
    await fireEvent.press(button(UPDATE));
    expect(save.mock.calls[0][0].result).toEqual({ distanceM: 21097.5, durationS: 5400, date });
  });

  it('without a VDOT it goes to the Pace tab', async () => {
    mockPlanData.data = planData();
    await render(<NewResultScreen />);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/pace');
    expect(screen.queryByLabelText('Thời gian')).toBeNull();
  });

  it('a failed load offers a retry', async () => {
    mockPlanData = { ...mockPlanData, status: 'error', data: null };
    await render(<NewResultScreen />);
    await fireEvent.press(button('Thử lại'));
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });
});

describe('NewResultScreen: saving', () => {
  it('confirming 51,3 saves 51.3, reloads, then returns to Pace', async () => {
    await calculate(T51_3);
    await fireEvent.press(button(UPDATE));
    expect(save).toHaveBeenCalledWith({
      userId: 'u1', result: { distanceM: 5000, durationS: 1170, date: day(0) }, badConditions: false, vdot: 51.3,
    });
    const order = [save, mockPlanData.reload, mockRouter.dismissTo].map((f) => (f as jest.Mock).mock.invocationCallOrder[0]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(mockRouter.dismissTo.mock.calls).toEqual([['/pace']]);
  });

  it('once saved, an older result from the calculator is no longer the one last typed (A35)', async () => {
    setPendingResult({ distanceM: 5000, durationS: 1500, date: day(-1) });
    await calculate(T51_3);
    expect(getPendingResult()).not.toBeNull();
    await fireEvent.press(button(UPDATE));
    expect(getPendingResult()).toBeNull();
  });

  it('counts one vdot_updated, only after the save worked', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network' });
    await calculate(T51_3);
    await fireEvent.press(button(UPDATE));
    expect(track).not.toHaveBeenCalled();
    await fireEvent.press(button(UPDATE));
    expect(jest.mocked(track).mock.calls).toEqual([['vdot_updated']]);
  });

  it('confirming a capped 54 saves 52, with the conditions as ticked', async () => {
    await render(<NewResultScreen />);
    await type(T54);
    await tickBadConditions();
    await fireEvent.press(button('Tính'));
    await fireEvent.press(button(UPDATE));
    expect(save.mock.calls[0][0]).toMatchObject({ vdot: 52, badConditions: true });
  });

  it('a failed save keeps the form and the proposal, and the retry saves the same again (Review Focus 3)', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network' });
    await calculate(T51_3);
    await fireEvent.press(button(UPDATE));
    expect(screen.getByText(NETWORK)).toBeOnTheScreen();
    expect(screen.getByDisplayValue(T51_3)).toBeOnTheScreen();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await fireEvent.press(button(UPDATE));
    expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/pace');
  });

  it('another result after failed saves names those that were tried, which may be stored (B19)', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network' }).mockResolvedValueOnce({ ok: false, error: 'network' });
    await calculate(T51_3);
    await fireEvent.press(button(UPDATE));
    await tickBadConditions();
    await fireEvent.press(button('Tính'));
    await fireEvent.press(button(UPDATE));
    await type('19:31');
    await fireEvent.press(button('Tính'));
    await fireEvent.press(button(UPDATE));
    const first = { distanceM: 5000, durationS: 1170, date: day(0) };
    expect(save.mock.calls[0][0].tried).toBeUndefined();
    expect(save.mock.calls[2][0]).toMatchObject({
      result: { durationS: 1171 },
      tried: [{ result: first, badConditions: false }, { result: first, badConditions: true }],
    });
  });

  it('a failed save is remembered after the form was closed, until one works', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network' });
    await calculate(T51_3);
    await fireEvent.press(button(UPDATE));
    await screen.unmount();
    await calculate('19:31');
    await fireEvent.press(button(UPDATE));
    expect(save.mock.calls[1][0].tried).toEqual([{ result: { distanceM: 5000, durationS: 1170, date: day(0) }, badConditions: false }]);
    await screen.unmount();
    await calculate('19:32');
    await fireEvent.press(button(UPDATE));
    expect(save.mock.calls[2][0].tried).toBeUndefined();
  });

  it('editing the form after that failure drops the error', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network' });
    await calculate(T51_3);
    await fireEvent.press(button(UPDATE));
    await type('19:20');
    expect(screen.queryByText(NETWORK)).toBeNull();
  });

  it('the form cannot be changed while the save runs, and can again after it failed', async () => {
    const finish = pending();
    await calculate(T51_3);
    await tapUpdate();
    const pick10K = () => fireEvent.press(screen.getByRole('radio', { name: '10K' }));
    await pick10K();
    await tickBadConditions();
    expect(screen.getByRole('radio', { name: '5K' })).toBeChecked();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    await finish({ ok: false, error: 'failed' });
    await pick10K();
    expect(screen.getByRole('radio', { name: '10K' })).toBeChecked();
  });

  it('a double tap saves once; the buttons and the swipe back are off while saving', async () => {
    const finish = pending();
    await calculate(T51_3);
    await tapUpdate(2);
    expect(save).toHaveBeenCalledTimes(1);
    expect(button(UPDATE)).toBeDisabled();
    expect(button(UPDATE)).toBeBusy();
    expect(button('Giữ VDOT cũ')).toBeDisabled();
    expect(mockScreen.mock.lastCall?.[0].options).toEqual({ gestureEnabled: false });
    await finish({ ok: false, error: 'failed' });
    expect(screen.getByText('Không lưu được. Thử lại nhé.')).toBeOnTheScreen();
    expect(button(UPDATE)).toBeEnabled();
  });

  it.each([
    ['nothing is known to be stored', {}, []],
    ['a part of it is stored', { partSaved: true as const }, [{ saved: true }]],
  ])('leaving after a failed save when %s: the reload knows it', async (_name, part, args) => {
    save.mockResolvedValueOnce({ ok: false, error: 'network', ...part });
    await calculate(T51_3);
    await fireEvent.press(button(UPDATE));
    expect(mockPlanData.reload).not.toHaveBeenCalled();
    await screen.unmount();
    expect(mockPlanData.reload.mock.calls).toEqual([args]);
  });

  it('a part stored by the first try still counts when the retry fails with nothing stored', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network', partSaved: true }).mockResolvedValueOnce({ ok: false, error: 'network' });
    await calculate(T51_3);
    await fireEvent.press(button(UPDATE));
    await fireEvent.press(button(UPDATE));
    await screen.unmount();
    expect(mockPlanData.reload.mock.calls).toEqual([[{ saved: true }]]);
  });

  it('signed out while saving: the next screen is left alone', async () => {
    const finish = pending();
    await calculate(T51_3);
    await tapUpdate();
    await screen.unmount();
    await finish({ ok: true });
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });
});

describe('NewResultScreen: correcting the newest result', () => {
  const SAVE = 'Lưu sửa đổi';
  const BACK = 'Kết quả đã sửa không được áp dụng, nên VDOT trước đó được dùng lại.';
  const entry = (id: number, vdot: number, daysAgo: number, result: Partial<NonNullable<VdotEntry['result']>> = {}): VdotEntry => {
    const date = day(-daysAgo);
    return { id, vdot, appliedOn: date, result: { id: id + 10, distanceM: 5000, durationS: 1196, date, badConditions: false, ...result } };
  };
  const good = entry(1, 50, 46);
  /** 38 from a mistyped time, applied yesterday. */
  const wrong = entry(2, 38, 1, { durationS: 1509 });
  const edit = async (...vdotHistory: VdotEntry[]) => {
    mockParams = { edit: '1' };
    mockPlanData.data = planData({ vdot: vdotHistory[0]?.vdot ?? null, vdotHistory });
    await render(<NewResultScreen />);
  };
  const recalculate = async (time: string) => {
    await type(time);
    await fireEvent.press(button('Tính'));
  };

  it('a drop to 38 corrected the next day becomes 50,4 at once, in the same entry (Review Focus 2)', async () => {
    await edit(wrong, good);
    expect(screen.getByRole('header', { name: 'Sửa kết quả' })).toBeOnTheScreen();
    await recalculate('19:47');
    expect(screen.getByRole('header', { name: 'VDOT từ 38,0 lên 50,4' })).toBeOnTheScreen();
    expect(screen.getByText(formatPace(pacesForVdot(50.4).T))).toBeOnTheScreen();
    expect(correct).not.toHaveBeenCalled();
    await fireEvent.press(button(SAVE));
    expect(correct.mock.calls).toEqual([
      [wrong, { result: { distanceM: 5000, durationS: 1187, date: day(-1) }, badConditions: false, vdot: 50.4 }],
    ]);
    expect(save).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled(); // a correction is not a new result
    const order = [correct, mockPlanData.reload, mockRouter.dismissTo].map((f) => (f as jest.Mock).mock.invocationCallOrder[0]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(mockRouter.dismissTo.mock.calls).toEqual([['/pace']]);
  });

  it('a newer entry from another phone, loaded while the form is open, does not take the place of the one before the correction (A32)', async () => {
    await edit(wrong, good);
    mockPlanData = { ...mockPlanData, data: planData({ vdot: 45, vdotHistory: [entry(3, 45, 0), wrong, good] }) };
    await screen.rerender(<NewResultScreen />);
    await recalculate('20:06');
    expect(screen.getByRole('header', { name: 'VDOT từ 38,0 lên 50,0' })).toBeOnTheScreen();
  });

  it('offers no race day after the day the corrected VDOT applied', async () => {
    const lastDay = () => toIsoDate(new Date(screen.getByTestId('result-date').props.range.end));
    await edit(entry(2, 38, 10), good);
    expect(lastDay()).toBe(day(-10));
    await screen.unmount();
    mockParams = {};
    await render(<NewResultScreen />);
    expect(lastDay()).toBe(day(0));
  });

  it('a corrected result that changes nothing brings the old VDOT and its paces back, after the confirm only', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await edit(wrong, good);
    await recalculate('20:06');
    expect(screen.getByRole('header', { name: 'VDOT từ 38,0 lên 50,0' })).toBeOnTheScreen();
    for (const text of [BACK, 'Kết quả gần bằng VDOT trước đó.', 'VDOT của kết quả này: 49,5 (ước tính)']) expect(screen.getByText(text)).toBeOnTheScreen();
    expect(announce).toHaveBeenLastCalledWith(expect.stringContaining(BACK));
    expect(screen.getByText(formatPace(pacesForVdot(50).T))).toBeOnTheScreen();
    expect(remove).not.toHaveBeenCalled();
    await fireEvent.press(button(SAVE));
    expect(remove.mock.calls).toEqual([[wrong]]);
    expect(correct).not.toHaveBeenCalled();
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
    expect(mockRouter.dismissTo.mock.calls).toEqual([['/pace']]);
    expect(track).not.toHaveBeenCalled(); // a removal is not a new result
  });

  it('after a removal the older entry, with no result, does not start a second trip to Pace', async () => {
    const bare = { ...good, result: null };
    mockPlanData.reload.mockImplementation(async () => {
      mockPlanData = { ...mockPlanData, data: planData({ vdot: 50, vdotHistory: [bare] }) };
    });
    await edit(wrong, bare);
    await recalculate('20:06');
    await fireEvent.press(button(SAVE));
    expect(mockRouter.dismissTo.mock.calls).toEqual([['/pace']]);
  });

  it('the only entry takes the corrected VDOT directly', async () => {
    await edit(good);
    await recalculate('21:48');
    expect(screen.getByRole('header', { name: 'VDOT từ 50,0 xuống 45,0' })).toBeOnTheScreen();
    await fireEvent.press(button(SAVE));
    expect(correct).toHaveBeenCalledWith(good, expect.objectContaining({ vdot: 45 }));
  });

  it.each<[string, Partial<NonNullable<VdotEntry['result']>>, string, string]>([
    ['a custom distance to half a metre', { distanceM: 10555.5, durationS: 3317, badConditions: true }, 'Khác', '55:17'],
    ['a half marathon over an hour', { distanceM: 21097.5, durationS: 6944 }, 'Half marathon', '1:55:44'],
  ])('starts with the saved result, and gives the same VDOT unchanged: %s', async (_name, saved, distance, time) => {
    const date = day(-25);
    const only = entry(2, 38, 20, { ...saved, date });
    await edit(only);
    expect(screen.getByRole('radio', { name: distance })).toBeChecked();
    expect(screen.getByDisplayValue(time)).toBeOnTheScreen();
    await fireEvent.press(button('Tính'));
    expect(screen.getByRole('header', { name: 'VDOT không đổi: 38,0' })).toBeOnTheScreen();
    await fireEvent.press(button(SAVE));
    const { distanceM, durationS, badConditions = false } = saved;
    expect(correct).toHaveBeenCalledWith(only, { result: { distanceM, durationS, date }, badConditions, vdot: 38 });
  });

  it.each([
    [-50, AGING],
    [-90, 'Kết quả đã hơn 12 tuần. Nên nhập một kết quả mới hơn.'],
  ])('a result from day %i keeps its age warning (spec 7.2)', async (offset, warning) => {
    await edit(entry(1, 50, 0, { date: day(offset) }));
    await fireEvent.press(button('Tính'));
    expect(screen.getByText(warning)).toBeOnTheScreen();
  });

  const PLAN = 'Giáo án hiện tại được tính theo VDOT cũ.';
  const REMAKE = `${PLAN} Nên tạo lại giáo án để cự ly khớp với VDOT mới.`;
  const plan = (vdot: number, raceIn = 90) => ({ id: 5, input: { vdot }, plan: { raceDate: day(raceIn) }, sessionIds: {} }) as unknown as PlanData['active'];
  it.each<[string, PlanData['active'], string, string | null]>([
    ['a plan made at the wrong VDOT', plan(38), '19:47', REMAKE],
    ['the VDOT before the wrong one comes back', plan(38), '20:06', REMAKE],
    ['the race is as close as a new plan may be', plan(38, 84), '19:47', REMAKE],
    ['the race is too close for a new plan', plan(38, 83), '19:47', PLAN],
    ['no plan', null, '19:47', null],
    ['a plan made at the VDOT that comes back', plan(50), '20:06', null],
    ['the VDOT stays the same', plan(50), '25:09', null],
    ['a plan whose race is over', plan(38, -1), '19:47', null],
  ])('says that the plan has the distances of the old VDOT: %s (B43)', async (_name, active, time, says) => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    mockParams = { edit: '1' };
    mockPlanData.data = planData({ vdot: 38, vdotHistory: [wrong, good], active });
    await render(<NewResultScreen />);
    await recalculate(time);
    expect(screen.queryByText(/Giáo án hiện tại/)?.props.children ?? null).toBe(says);
    expect(/Giáo án hiện tại.*?VDOT cũ\.( Nên tạo lại.*?VDOT mới\.)?/.exec(String(announce.mock.lastCall))?.[0] ?? null).toBe(says);
  });

  it('a new result says nothing about the plan (B43)', async () => {
    mockPlanData.data = { ...(mockPlanData.data as PlanData), active: plan(50) };
    await calculate(T51_3);
    expect(screen.getByRole('header', { name: 'VDOT từ 50,0 lên 51,3' })).toBeOnTheScreen();
    expect(screen.queryByText(/Giáo án hiện tại/)).toBeNull();
  });

  it('"Hủy" goes back and writes nothing, before and after "Tính"', async () => {
    await edit(wrong, good);
    await fireEvent.press(button('Hủy'));
    await recalculate('19:47');
    await fireEvent.press(button('Hủy'));
    expect(mockRouter.back).toHaveBeenCalledTimes(2);
    for (const write of [save, correct, remove]) expect(write).not.toHaveBeenCalled();
  });

  it('a failed save keeps the proposal, and the retry corrects the same entry', async () => {
    correct.mockResolvedValueOnce({ ok: false, error: 'network' });
    await edit(wrong, good);
    await recalculate('19:47');
    await fireEvent.press(button(SAVE));
    expect(screen.getByText(NETWORK)).toBeOnTheScreen();
    expect(mockPlanData.reload).not.toHaveBeenCalled();
    await fireEvent.press(button(SAVE));
    expect(correct.mock.calls[1]).toEqual(correct.mock.calls[0]);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/pace');
  });

  it('a failed removal keeps the proposal, and the retry removes the same entry', async () => {
    remove.mockResolvedValueOnce({ ok: false, error: 'network' });
    await edit(wrong, good);
    await recalculate('20:06');
    await fireEvent.press(button(SAVE));
    expect(screen.getByText(NETWORK)).toBeOnTheScreen();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await fireEvent.press(button(SAVE));
    expect(remove.mock.calls).toEqual([[wrong], [wrong]]);
    expect(mockRouter.dismissTo.mock.calls).toEqual([['/pace']]);
    await screen.unmount();
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1); // the save's own
  });

  it('a failed removal, then a correction of the entry that is already gone: the error shows, and it stays here', async () => {
    remove.mockResolvedValueOnce({ ok: false, error: 'network' });
    correct.mockResolvedValueOnce({ ok: false, error: 'failed' });
    await edit(wrong, good);
    await recalculate('20:06');
    await fireEvent.press(button(SAVE));
    await recalculate('19:47');
    await fireEvent.press(button(SAVE));
    expect(correct).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Không lưu được. Thử lại nhé.')).toBeOnTheScreen();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  it('leaving after a failed save reloads, "Hủy" or back gesture, but not before leaving', async () => {
    correct.mockResolvedValueOnce({ ok: false, error: 'network' });
    await edit(wrong, good);
    await recalculate('19:47');
    await fireEvent.press(button(SAVE));
    await fireEvent.press(button('Hủy'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockPlanData.reload).not.toHaveBeenCalled();
    await screen.unmount(); // what the router does on either way back
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
  });

  it('leaving without a failed save does not reload', async () => {
    await edit(wrong, good);
    await recalculate('19:47');
    await fireEvent.press(button('Hủy'));
    await screen.unmount();
    expect(mockPlanData.reload).not.toHaveBeenCalled();
  });

  it.each<[string, VdotEntry[]]>([
    ['there is no VDOT', []],
    ['the newest entry has no result', [{ ...wrong, result: null }, good]],
  ])('goes to the Pace tab when %s', async (_name, history) => {
    await edit(...history);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/pace');
    expect(screen.queryByLabelText('Thời gian')).toBeNull();
  });
});
