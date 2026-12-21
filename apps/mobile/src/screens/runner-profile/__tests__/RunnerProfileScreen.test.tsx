import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import type { PlanInput } from '@paceplan/core';

import { clearPlanDraft, dropDraftPersonal, patchPlanDraft, getPlanDraft } from '@/data/planDraft';
import { setPendingResult } from '@/data/pendingResult';

import RunnerProfileScreen from '../RunnerProfileScreen';

const mockRouter = { navigate: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));

const raceDate = new Date();
raceDate.setDate(raceDate.getDate() + 126);
const goal = (g: 'HM' | 'FM') => ({ goal: g, raceDate, goalTime: g === 'HM' ? '1:45:00' : '3:45:00' });

const KM = 'Km mỗi tuần, trung bình 6 tuần qua';
const LONGEST = 'Buổi chạy dài nhất trong 6 tuần qua'; // the Km / Phút chips
const LONGEST_KM = 'Số km';
const LONGEST_MIN = 'Số phút';
const RUNS = 'Số buổi mỗi tuần';
const FAST = '6 tuần qua bạn có tập chạy nhanh không (tempo, interval, biến tốc)?';
const CONSISTENT = 'Bạn đã chạy đều được bao lâu?';
const choose = (group: string, option: string) => fireEvent.press(within(screen.getByLabelText(group)).getByRole('radio', { name: option }));
const nextButton = () => screen.getByRole('button', { name: 'Tiếp tục' });
const next = () => fireEvent.press(nextButton());
const pause = () => act(() => jest.advanceTimersByTime(1000)); // the typing pause that brings errors out

async function fillHm() {
  await fireEvent.changeText(screen.getByLabelText(KM), '40');
  await fireEvent.changeText(screen.getByLabelText(LONGEST_KM), '15');
  await choose(CONSISTENT, '4 đến 5 tuần');
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  clearPlanDraft();
  setPendingResult(null);
  mockPlanData = { status: 'ready', data: { vdot: 50, active: null, profile: null }, reload: jest.fn() };
});

afterEach(() => jest.useRealTimers());

describe('RunnerProfileScreen', () => {
  it('the optional part has a heading (A88)', async () => {
    patchPlanDraft({ goal: goal('HM') });
    await render(<RunnerProfileScreen />);
    expect(screen.getByRole('header', { name: 'Thông tin thêm (không bắt buộc)' })).toBeOnTheScreen();
  });

  it('asks the fast-workout question for FM only', async () => {
    patchPlanDraft({ goal: goal('HM') });
    const hm = await render(<RunnerProfileScreen />);
    expect(screen.queryByLabelText(FAST)).toBeNull();
    await hm.unmount();
    patchPlanDraft({ goal: goal('FM') });
    await render(<RunnerProfileScreen />);
    expect(screen.getByLabelText(FAST)).toBeOnTheScreen();
  });

  it('offers 3–7 runs for HM and 3–6 for FM; 7 kept from an HM draft becomes 6', async () => {
    patchPlanDraft({ goal: goal('HM') });
    const hm = await render(<RunnerProfileScreen />);
    await fillHm();
    await choose(RUNS, '7');
    expect(within(screen.getByLabelText(RUNS)).getAllByRole('radio')).toHaveLength(5);
    await next();
    expect(getPlanDraft().input?.runsPerWeek).toBe(7);
    await hm.unmount();

    patchPlanDraft({ goal: goal('FM') });
    await render(<RunnerProfileScreen />);
    expect(within(screen.getByLabelText(RUNS)).getAllByRole('radio')).toHaveLength(4);
    expect(within(screen.getByLabelText(RUNS)).getByRole('radio', { name: '6' })).toBeChecked();
    await fireEvent.changeText(screen.getByLabelText(KM), '60');
    await choose(FAST, 'Có');
    await next();
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/create-plan/plans');
    expect(getPlanDraft().input).toMatchObject({ goal: 'FM', runsPerWeek: 6 });
  });

  it('a valid HM form goes to generating and keeps input, personal and no first result', async () => {
    patchPlanDraft({ goal: goal('HM') });
    await render(<RunnerProfileScreen />);
    await fillHm();
    await next();
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan/generating');
    expect(getPlanDraft()).toMatchObject({ input: { goal: 'HM', currentKmPerWeek: 40, vdot: 50 }, personal: { displayName: null }, firstResult: null });
  });

  it('a valid FM form goes to the plan choice', async () => {
    patchPlanDraft({ goal: goal('FM') });
    await render(<RunnerProfileScreen />);
    await fireEvent.changeText(screen.getByLabelText(KM), '60');
    await fireEvent.changeText(screen.getByLabelText(LONGEST_KM), '25');
    await choose(FAST, 'Có');
    await choose(CONSISTENT, 'Từ 6 tuần');
    await next();
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan/plans');

    // Back from the plan choice and forward again: the chosen plan is still there.
    patchPlanDraft({ input: { ...(getPlanDraft().input as PlanInput), fmPlan: 'cycle5' } });
    await next();
    expect(getPlanDraft().input?.fmPlan).toBe('cycle5');

    // Other answers: the choice was made for other ones, so the next screen starts from its suggestion.
    await choose(FAST, 'Không');
    await next();
    expect(getPlanDraft().input).not.toHaveProperty('fmPlan');
  });

  it('with only a pending result, its VDOT (1 decimal) is used and it travels as the first result', async () => {
    mockPlanData = { status: 'ready', data: { vdot: null, active: null, profile: null }, reload: jest.fn() };
    const pending = { distanceM: 5000, durationS: 1157, date: '2026-12-01' };
    setPendingResult(pending);
    patchPlanDraft({ goal: goal('HM') });
    await render(<RunnerProfileScreen />);
    await fillHm();
    await next();
    expect(getPlanDraft().input?.vdot).toBe(52);
    expect(getPlanDraft().firstResult).toEqual(pending);
  });

  it('"Tiếp tục" is disabled until every required answer is in; an empty form shows no error', async () => {
    patchPlanDraft({ goal: goal('HM') });
    await render(<RunnerProfileScreen />);
    expect(nextButton()).toBeDisabled();
    expect(screen.queryByText(/^(Nhập|Giáo án cần)/)).toBeNull();
    await fireEvent.changeText(screen.getByLabelText(KM), '40');
    await fireEvent.changeText(screen.getByLabelText(LONGEST_KM), '15');
    expect(nextButton()).toBeDisabled();
    await choose(CONSISTENT, '4 đến 5 tuần');
    expect(nextButton()).toBeEnabled();
  });

  it('a longest run above the weekly km is an error on that field, in the chosen unit (Review Focus 5)', async () => {
    patchPlanDraft({ goal: goal('HM') });
    await render(<RunnerProfileScreen />);
    await fillHm();
    await fireEvent.changeText(screen.getByLabelText(LONGEST_KM), '45');
    await pause();
    expect(screen.getByText(/Nhập từ 5 đến 50 km, không quá số km mỗi tuần/)).toBeOnTheScreen();
    await choose(LONGEST, 'Phút');
    expect(screen.queryByText(/không quá số km mỗi tuần/)).toBeNull();
    await fireEvent.changeText(screen.getByLabelText(/^Số phút/), '270'); // about 47 km at VDOT 50, over 40 km a week
    await pause();
    expect(screen.getByText(/Nhập từ 20 đến 300 phút/)).toBeOnTheScreen();
    expect(nextButton()).toBeDisabled();
  });

  // VDOT and km a week leave the minutes themselves allowed: only the estimated km are not (A4).
  it.each([[30, '40', 'Quãng đường ước tính của buổi này dưới 5 km. Cần một buổi chạy dài ít nhất 5 km trong 6 tuần qua.'],
    [50, '300', 'Quãng đường ước tính của buổi này trên 50 km. Hãy kiểm tra lại số phút.']])('VDOT %d, a longest run of %s minutes: the error says what is wrong with it', async (vdot, minutes, text) => {
    mockPlanData.data = { vdot, active: null, profile: null };
    patchPlanDraft({ goal: goal('HM') });
    await render(<RunnerProfileScreen />);
    await fillHm();
    await fireEvent.changeText(screen.getByLabelText(KM), '200');
    await choose(LONGEST, 'Phút');
    await fireEvent.changeText(screen.getByLabelText(/^Số phút/), minutes);
    await pause();
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(nextButton()).toBeDisabled();
  });

  it('a wrong field shows its error while other answers are still missing', async () => {
    patchPlanDraft({ goal: goal('HM') });
    await render(<RunnerProfileScreen />);
    await fireEvent.changeText(screen.getByLabelText(KM), '500');
    await pause();
    expect(screen.getByText('Nhập từ 0 đến 200 km')).toBeOnTheScreen();
    expect(nextButton()).toBeDisabled();
  });

  it('a new weekly km clears the error of the longest run, which depends on it', async () => {
    patchPlanDraft({ goal: goal('HM') });
    await render(<RunnerProfileScreen />);
    await fillHm();
    await fireEvent.changeText(screen.getByLabelText(LONGEST_KM), '45');
    await pause();
    await fireEvent.changeText(screen.getByLabelText(KM), '60');
    await pause();
    expect(screen.queryByText(/không quá số km mỗi tuần/)).toBeNull();
  });

  it('left open until the race is too close, "Tiếp tục" says so instead of doing nothing (B20)', async () => {
    const closest = new Date();
    closest.setDate(closest.getDate() + 84);
    patchPlanDraft({ goal: { ...goal('HM'), raceDate: closest } });
    await render(<RunnerProfileScreen />);
    await fillHm();
    jest.setSystemTime(Date.now() + 86_400_000);
    await fireEvent.changeText(screen.getByLabelText(KM), '45'); // and at once, before the typing pause
    await next();
    expect(mockRouter.navigate).not.toHaveBeenCalled();
    expect(screen.getByText(/ít nhất 12 tuần/)).toBeOnTheScreen();
    expect(nextButton()).toBeDisabled();
  });

  it('stays put when the draft is cleared under it (saving, Task 7)', async () => {
    patchPlanDraft({ goal: goal('HM') });
    const view = await render(<RunnerProfileScreen />);
    clearPlanDraft();
    await view.rerender(<RunnerProfileScreen />);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('shows the hours for 60 minutes and more', async () => {
    patchPlanDraft({ goal: goal('FM') });
    await render(<RunnerProfileScreen />);
    await choose(LONGEST, 'Phút');
    await fireEvent.changeText(screen.getByLabelText(LONGEST_MIN), '150');
    expect(screen.getByText('2 giờ 30 phút')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText(LONGEST_MIN), '300');
    expect(screen.getByText('5 giờ')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText(LONGEST_MIN), '301'); // refused, so no estimate of it (A53)
    expect(screen.queryByText(/giờ/)).toBeNull();
  });

  it('a form-level block (too few km for an HM) shows its text', async () => {
    patchPlanDraft({ goal: goal('HM') });
    await render(<RunnerProfileScreen />);
    await fillHm();
    await fireEvent.changeText(screen.getByLabelText(KM), '8');
    await fireEvent.changeText(screen.getByLabelText(LONGEST_KM), '5');
    await pause();
    expect(screen.getByText(/cần bạn đang chạy ít nhất \d+ km mỗi tuần\. Hãy tăng dần/)).toBeOnTheScreen();
    expect(nextButton()).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Tên'), 'Lan'); // typing in an unrelated field keeps it
    expect(screen.getByText(/cần bạn đang chạy ít nhất \d+ km mỗi tuần\. Hãy tăng dần/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText(KM), '40');
    expect(screen.queryByText(/cần bạn đang chạy ít nhất/)).toBeNull();
  });

  it('going back and returning keeps every value (Review Focus 3)', async () => {
    patchPlanDraft({ goal: goal('HM') });
    const first = await render(<RunnerProfileScreen />);
    await fillHm();
    await fireEvent.changeText(screen.getByLabelText('Tên'), 'Lan');
    await choose('Giới tính', 'Nữ');
    await first.unmount();
    await render(<RunnerProfileScreen />);
    expect(screen.getByDisplayValue('40')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('15')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Lan')).toBeOnTheScreen();
    expect(within(screen.getByLabelText(CONSISTENT)).getByRole('radio', { name: '4 đến 5 tuần' })).toBeChecked();
    expect(within(screen.getByLabelText('Giới tính')).getByRole('radio', { name: 'Nữ' })).toBeChecked();
  });

  it('answers kept from before the app was killed come with the saved personal fields, and the same FM plan', async () => {
    mockPlanData.data = { vdot: 50, active: null, profile: { displayName: 'Minh', birthYear: 1985, sex: 'male', weightKg: 70.5, heightCm: 175 } };
    patchPlanDraft({ goal: goal('FM') });
    const first = await render(<RunnerProfileScreen />);
    await fireEvent.changeText(screen.getByLabelText(KM), '60');
    await fireEvent.changeText(screen.getByLabelText(LONGEST_KM), '15');
    await choose(FAST, 'Có');
    await choose(CONSISTENT, 'Từ 6 tuần');
    await next();
    await first.unmount();
    const { input } = getPlanDraft();
    dropDraftPersonal();
    const { goal: kept, profile } = getPlanDraft();
    clearPlanDraft();
    patchPlanDraft({ goal: kept, profile, lastInput: { ...(input as PlanInput), fmPlan: 'cycle4' } }); // what a start reads
    await render(<RunnerProfileScreen />);
    expect(screen.getByLabelText(KM)).toHaveDisplayValue('60');
    expect(screen.getByLabelText('Tên')).toHaveDisplayValue('Minh');
    await next();
    expect(getPlanDraft().input).toEqual({ ...input, fmPlan: 'cycle4' });
    expect(getPlanDraft().personal).toMatchObject({ displayName: 'Minh', weightKg: 70.5 });
  });

  it.each(['loading', 'error'])('opened from a link while the data is %s, it goes to the goal step: the saved personal fields are not there yet', async (status) => {
    mockPlanData = { ...mockPlanData, status, data: null };
    patchPlanDraft({ goal: goal('HM') });
    await render(<RunnerProfileScreen />);
    expect(mockRouter.replace).toHaveBeenCalledWith('/create-plan');
  });

  it('pre-fills the optional fields from the saved profile', async () => {
    mockPlanData = {
      status: 'ready',
      data: { vdot: 50, active: null, profile: { displayName: 'Minh', birthYear: 1985, sex: 'male', weightKg: 70.5, heightCm: 175 } },
      reload: jest.fn(),
    };
    patchPlanDraft({ goal: goal('HM') });
    await render(<RunnerProfileScreen />);
    expect(screen.getByDisplayValue('Minh')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('1985')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('70,5')).toBeOnTheScreen();
  });

  it('without a goal step it goes back to create-plan and does not crash', async () => {
    await render(<RunnerProfileScreen />);
    expect(mockRouter.replace).toHaveBeenCalledWith('/create-plan');
  });
});
