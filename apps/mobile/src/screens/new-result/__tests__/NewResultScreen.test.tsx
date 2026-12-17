import { formatPace, pacesForVdot } from '@paceplan/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, ScrollView } from 'react-native';

import { toIsoDate } from '@/components';
import { planData } from '@/data/testData';
import { saveVdot } from '@/data/vdotApi';

import NewResultScreen from '../NewResultScreen';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
const mockRouter = { back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), canGoBack: jest.fn(() => true) };
const mockScreen = jest.fn<null, [{ options: object }]>(() => null);
let mockParams: { distance?: string; date?: string };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: (props: { options: object }) => mockScreen(props) },
}));
jest.mock('@/auth/SessionProvider', () => ({ useSession: () => ({ session: { user: { id: 'u1' } }, loading: false }) }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));
jest.mock('@/data/vdotApi', () => ({ saveVdot: jest.fn() }));
const save = jest.mocked(saveVdot);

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
const AGING = 'Kết quả đã hơn 6 tuần, pace có thể không còn đúng.';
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
    const { onClick } = button(UPDATE).props;
    for (let i = 0; i < times; i++) onClick({ stopPropagation() {} });
  });
const pending = () => {
  let finish: (v: Awaited<ReturnType<typeof saveVdot>>) => void = () => {};
  save.mockReturnValueOnce(new Promise((r) => (finish = r)));
  return (v: Awaited<ReturnType<typeof saveVdot>>) => act(async () => finish(v));
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  current(30);
  save.mockResolvedValue({ ok: true });
});

describe('NewResultScreen: the proposal', () => {
  it('a higher result proposes its VDOT with the new paces, and saves nothing yet', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await calculate(T51_3);
    expect(screen.getByRole('header', { name: 'VDOT 50,0 → 51,3' })).toBeOnTheScreen();
    expect(screen.getByText('VDOT của kết quả này: 51,3 (ước tính)')).toBeOnTheScreen();
    expect(screen.getByText(formatPace(pacesForVdot(51.3).T))).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/^VDOT 50,0 → 51,3\. /));
    expect(screen.queryByRole('button', { name: 'Tính' })).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it('a capped raise shows the paces it would apply, not those of the result', async () => {
    await calculate(T54);
    expect(screen.getByText(formatPace(pacesForVdot(52).T))).toBeOnTheScreen();
  });

  it('too soon after the last change: the paces of the result, only "Đóng", and nothing is written', async () => {
    current(5);
    await calculate(T54);
    expect(screen.getByRole('header', { name: 'Giữ VDOT 50,0' })).toBeOnTheScreen();
    expect(screen.getByText(formatPace(pacesForVdot(54).T))).toBeOnTheScreen();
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
    expect(screen.getByRole('header', { name: 'VDOT 50,0 → 51,3' })).toBeOnTheScreen();
    expect(screen.getByText(AGING)).toBeOnTheScreen();
    expect(announce).toHaveBeenLastCalledWith(expect.stringContaining(AGING));
  });

  it('a result over 12 weeks old says so once, in the note', async () => {
    mockParams = { date: day(-90) };
    await calculate(T51_3);
    expect(screen.getByText(/không quá 12 tuần/)).toBeOnTheScreen();
    expect(screen.queryByText(/Kết quả đã hơn/)).toBeNull();
  });

  it('scrolls to the proposal, its title in view', async () => {
    const scrollTo = jest.mocked(ScrollView.prototype.scrollTo);
    await calculate(T51_3);
    await fireEvent(screen.getByRole('header', { name: 'VDOT 50,0 → 51,3' }), 'layout', { nativeEvent: { layout: { x: 0, y: 600, width: 300, height: 500 } } });
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 584, animated: false }); // a gap of space.md above the title
  });

  it('a lower result in bad conditions does not count', async () => {
    await render(<NewResultScreen />);
    await type(T47_5);
    await tickBadConditions();
    await fireEvent.press(button('Tính'));
    expect(screen.getByText('Điều kiện xấu nên kết quả này không tính.')).toBeOnTheScreen();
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
  });
});

describe('NewResultScreen: the form', () => {
  it('starts as 5K today, with "Tính" disabled', async () => {
    await render(<NewResultScreen />);
    expect(screen.getByRole('radio', { name: '5K' })).toBeChecked();
    expect(button('Tính')).toBeDisabled();
  });

  it('a link with a distance and a date fills them in', async () => {
    const date = day(-4);
    mockParams = { distance: 'HM', date };
    await render(<NewResultScreen />);
    expect(screen.getByRole('radio', { name: 'HM' })).toBeChecked();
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
      userId: 'u1', result: { distanceM: 5000, durationS: 1170, date: day(0) }, badConditions: false, vdot: 51.3, resultId: undefined,
    });
    const order = [save, mockPlanData.reload, mockRouter.dismissTo].map((f) => (f as jest.Mock).mock.invocationCallOrder[0]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(mockRouter.dismissTo.mock.calls).toEqual([['/pace']]);
  });

  it('confirming a capped 54 saves 52, with the conditions as ticked', async () => {
    await render(<NewResultScreen />);
    await type(T54);
    await tickBadConditions();
    await fireEvent.press(button('Tính'));
    await fireEvent.press(button(UPDATE));
    expect(save.mock.calls[0][0]).toMatchObject({ vdot: 52, badConditions: true });
  });

  it('the entry failing after the result was stored: the retry passes its id (Review Focus 3)', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network', resultId: 7 });
    await calculate(T51_3);
    await fireEvent.press(button(UPDATE));
    expect(screen.getByText(NETWORK)).toBeOnTheScreen();
    expect(screen.getByDisplayValue(T51_3)).toBeOnTheScreen();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await fireEvent.press(button(UPDATE));
    expect(save.mock.calls[1][0]).toMatchObject({ vdot: 51.3, resultId: 7 });
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/pace');
  });

  it('editing the form after that failure drops the id and the error: it is another result', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network', resultId: 7 });
    await calculate(T51_3);
    await fireEvent.press(button(UPDATE));
    await type('19:20');
    expect(screen.queryByText(NETWORK)).toBeNull();
    await fireEvent.press(button('Tính'));
    await fireEvent.press(button(UPDATE));
    expect(save.mock.calls[1][0].resultId).toBeUndefined();
  });

  it('a result edited while the save runs never takes the id of the first one', async () => {
    const finish = pending();
    await calculate(T51_3);
    await tapUpdate();
    await type('19:20');
    expect(button('Tính')).toBeDisabled();
    await finish({ ok: false, error: 'failed', resultId: 7 });
    expect(screen.getByText('Không lưu được. Thử lại nhé.')).toBeOnTheScreen();
    await fireEvent.press(button('Tính'));
    expect(screen.queryByText('Không lưu được. Thử lại nhé.')).toBeNull();
    await fireEvent.press(button(UPDATE));
    expect(save.mock.calls[1][0].resultId).toBeUndefined();
  });

  it('a double tap saves once; the buttons and the swipe back are off while saving', async () => {
    const finish = pending();
    await calculate(T51_3);
    await tapUpdate(2);
    expect(save).toHaveBeenCalledTimes(1);
    expect(button(UPDATE)).toBeDisabled();
    expect(button('Giữ VDOT cũ')).toBeDisabled();
    expect(mockScreen.mock.lastCall?.[0].options).toEqual({ gestureEnabled: false });
    await finish({ ok: false, error: 'failed' });
    expect(screen.getByText('Không lưu được. Thử lại nhé.')).toBeOnTheScreen();
    expect(button(UPDATE)).toBeEnabled();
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
