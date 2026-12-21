import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { saveProfile, type Profile } from '@/data/planApi';
import { clearPlanDraft, getPlanDraft, patchPlanDraft } from '@/data/planDraft';
import { planData } from '@/data/testData';
import RunnerProfileScreen from '@/screens/runner-profile/RunnerProfileScreen';

import PersonalInfoScreen from '../PersonalInfoScreen';

const mockRouter = { back: jest.fn(), dismissTo: jest.fn(), replace: jest.fn(), navigate: jest.fn() };
const mockScreen = jest.fn<null, [{ options: object }]>(() => null);
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, Stack: { Screen: (props: { options: object }) => mockScreen(props) } }));
jest.mock('@/auth/SessionProvider', () => ({ useSession: () => ({ session: { user: { id: 'u1' } } }) }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));
jest.mock('@/data/planApi', () => ({ saveProfile: jest.fn() }));
const save = jest.mocked(saveProfile);

const minh: Profile = { displayName: 'Minh', birthYear: 1990, sex: 'male', weightKg: 70.5, heightCm: 172 };
const NAME = 'Tên';
const WEIGHT = 'Cân nặng (kg)';
const saveButton = () => screen.getByRole('button', { name: 'Lưu' });
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  clearPlanDraft();
  save.mockResolvedValue({ ok: true });
  mockPlanData = { status: 'ready', data: planData({ profile: minh }), reload: jest.fn(async () => {}) };
});

afterEach(() => jest.useRealTimers());

describe('PersonalInfoScreen', () => {
  it('starts with the saved data, and "Lưu" waits for a change', async () => {
    await render(<PersonalInfoScreen />);
    for (const text of ['Minh', '1990', '70,5', '172']) expect(screen.getByDisplayValue(text)).toBeOnTheScreen();
    expect(within(screen.getByLabelText('Giới tính')).getByRole('radio', { name: 'Nam' })).toBeChecked();
    expect(saveButton()).toBeDisabled();
    await type(WEIGHT, '65');
    expect(saveButton()).toBeEnabled();
    await type(WEIGHT, '70.50'); // the same weight, typed another way
    expect(saveButton()).toBeDisabled();
  });

  it('the name and the birth year state their purpose, so iOS can fill them in (A89)', async () => {
    await render(<PersonalInfoScreen />);
    expect(screen.getByLabelText(NAME)).toHaveProp('textContentType', 'name');
    expect(screen.getByLabelText('Năm sinh')).toHaveProp('textContentType', 'birthdateYear');
    expect(screen.getByLabelText(WEIGHT)).not.toHaveProp('textContentType');
  });

  it('emptying the name saves null and sends no other field, then reloads and goes back (A32)', async () => {
    await render(<PersonalInfoScreen />);
    await type(NAME, '');
    await fireEvent.press(saveButton());
    expect(save.mock.calls).toEqual([['u1', { displayName: null }]]);
    expect(mockPlanData.reload.mock.calls).toEqual([[{ saved: true }]]);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockPlanData.reload.mock.invocationCallOrder[0]).toBeLessThan(mockRouter.back.mock.invocationCallOrder[0]);
  });

  it('data loaded again while the form is open does not reset what was typed (A32)', async () => {
    await render(<PersonalInfoScreen />);
    await type(NAME, 'Minh Anh');
    mockPlanData = { ...mockPlanData, data: planData({ profile: { ...minh, displayName: 'Lan', weightKg: 60 } }) };
    await screen.rerender(<PersonalInfoScreen />);
    expect(screen.getByDisplayValue('Minh Anh')).toBeOnTheScreen();
    await fireEvent.press(saveButton());
    expect(save.mock.calls).toEqual([['u1', { displayName: 'Minh Anh' }]]); // the weight of the other phone stays
  });

  it('a runner with nothing saved can add one field', async () => {
    mockPlanData.data = planData();
    await render(<PersonalInfoScreen />);
    expect(saveButton()).toBeDisabled();
    await type(WEIGHT, '65');
    await fireEvent.press(saveButton());
    expect(save).toHaveBeenCalledWith('u1', { weightKg: 65 });
  });

  it('a weight of 300 shows the bounds after the typing pause and disables "Lưu"', async () => {
    await render(<PersonalInfoScreen />);
    await type(WEIGHT, '300');
    expect(saveButton()).toBeDisabled();
    expect(screen.queryByText('Nhập từ 30 đến 200 kg')).toBeNull();
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText('Nhập từ 30 đến 200 kg')).toBeOnTheScreen();
  });

  it('a network error keeps the typed values and the draft, and the retry saves them', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network' });
    patchPlanDraft({ firstResult: null });
    await render(<PersonalInfoScreen />);
    await type(WEIGHT, '65');
    await fireEvent.press(saveButton());
    expect(screen.getByText('Không có kết nối mạng. Kiểm tra mạng rồi thử lại.')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('65')).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(getPlanDraft()).toEqual({ firstResult: null });
    await fireEvent.press(saveButton());
    expect(save).toHaveBeenLastCalledWith('u1', { weightKg: 65 });
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('a field typed back after a save without an answer is sent again: the new value may be stored', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network' });
    await render(<PersonalInfoScreen />);
    await type(WEIGHT, '65');
    await fireEvent.press(saveButton());
    await type(WEIGHT, '70,5');
    expect(saveButton()).toBeEnabled();
    await fireEvent.press(saveButton());
    expect(save).toHaveBeenLastCalledWith('u1', { weightKg: 70.5 });
  });

  it('leaving after a failed save reloads, since the write may have reached the server; not before leaving', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network' });
    const view = await render(<PersonalInfoScreen />);
    await type(WEIGHT, '65');
    await fireEvent.press(saveButton());
    expect(mockPlanData.reload).not.toHaveBeenCalled();
    await view.unmount(); // what the back gesture does
    expect(mockPlanData.reload.mock.calls).toEqual([[]]); // perhaps written: the data on screen may stay
  });

  it('leaving after the retry worked, or without saving, does not reload again', async () => {
    save.mockResolvedValueOnce({ ok: false, error: 'network' });
    const view = await render(<PersonalInfoScreen />);
    await type(WEIGHT, '65');
    await fireEvent.press(saveButton());
    await fireEvent.press(saveButton());
    await view.unmount();
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1); // the save's own
    const untouched = await render(<PersonalInfoScreen />);
    await untouched.unmount();
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
  });

  it('a double tap saves once, and the back gesture is off meanwhile', async () => {
    let finish: (r: { ok: true }) => void = () => {};
    save.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    await render(<PersonalInfoScreen />);
    await type(WEIGHT, '65');
    const target = saveButton();
    await act(async () => {
      void fireEvent.press(target);
      void fireEvent.press(target);
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(mockScreen.mock.lastCall?.[0].options).toEqual({ gestureEnabled: false });
    await act(async () => finish({ ok: true }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('signed out while saving: the next account keeps its draft and its route', async () => {
    let finish: (r: { ok: true }) => void = () => {};
    save.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const view = await render(<PersonalInfoScreen />);
    await type(WEIGHT, '65');
    const target = saveButton();
    await act(async () => void fireEvent.press(target));
    await view.unmount();
    patchPlanDraft({ firstResult: null });
    await act(async () => finish({ ok: true }));
    expect(getPlanDraft()).toEqual({ firstResult: null });
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it.each([
    ['confirmed', { ok: true as const }],
    ['without an answer', { ok: false as const, error: 'network' as const }],
  ])('a save %s drops the personal fields of a plan begun before, not its other answers (B18, D8)', async (_name, res) => {
    save.mockResolvedValueOnce(res);
    const raceDate = new Date();
    raceDate.setDate(raceDate.getDate() + 126);
    patchPlanDraft({ goal: { goal: 'HM', raceDate, goalTime: '1:45:00' } });
    const step = await render(<RunnerProfileScreen />);
    await type('Km mỗi tuần, trung bình 6 tuần qua', '45');
    await step.unmount();

    const form = await render(<PersonalInfoScreen />);
    await type(WEIGHT, '65');
    await fireEvent.press(saveButton());
    await form.unmount();
    mockPlanData.data = planData({ vdot: 50, profile: { ...minh, weightKg: 65 } }); // the reload

    await render(<RunnerProfileScreen />);
    expect(screen.getByLabelText(WEIGHT)).toHaveDisplayValue('65');
    expect(screen.getByLabelText('Km mỗi tuần, trung bình 6 tuần qua')).toHaveDisplayValue('45');
  });

  it('a half-typed plan with the old weight does not come back over the new one (Review Focus 4)', async () => {
    const raceDate = new Date();
    raceDate.setDate(raceDate.getDate() + 126);
    const goal = { goal: 'HM' as const, raceDate, goalTime: '1:45:00' };
    patchPlanDraft({ goal });
    const draft = await render(<RunnerProfileScreen />);
    await type(WEIGHT, '70');
    await draft.unmount();

    mockPlanData.reload.mockImplementation(async () => {
      mockPlanData.data = planData({ vdot: 50, profile: { ...minh, weightKg: 65 } });
    });
    const form = await render(<PersonalInfoScreen />);
    await type(WEIGHT, '65');
    await fireEvent.press(saveButton());
    await form.unmount();

    patchPlanDraft({ goal }); // the goal step again
    await render(<RunnerProfileScreen />);
    expect(screen.getByLabelText(WEIGHT)).toHaveDisplayValue('65');
  });

  it.each(['loading', 'error'])('opened from a link while the data is %s, it goes to Profile: an empty form could wipe the saved data', async (status) => {
    mockPlanData = { ...mockPlanData, status, data: null };
    await render(<PersonalInfoScreen />);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/profile');
    expect(screen.queryByLabelText(WEIGHT)).toBeNull();
  });
});
