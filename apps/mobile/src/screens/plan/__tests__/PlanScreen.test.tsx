import { addDays, daysBetween, generatePlan, mondayWeeks, type Plan, type PlanInput } from '@paceplan/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AppState, ScrollView } from 'react-native';

import { barZone } from '@/components';
import { styles as textStyles } from '@/components/AppText/AppText.styles';
import { planData, runLog } from '@/data/testData';
import { formatDate } from '@/i18n/formatDate';
import { dark } from '@/theme/themes';

import PlanScreen from '../PlanScreen';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
const mockRouter = { navigate: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
const mockSymbol = jest.fn<null, [{ name: string }]>(() => null);
jest.mock('expo-symbols', () => ({ SymbolView: (props: { name: string }) => mockSymbol(props) }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));

const hm: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-21', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+',
};
const fm: PlanInput = { ...hm, goal: 'FM', goalTimeS: 14400, fastWorkouts6w: true, fmPlan: '2Q' };

const goTo = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  jest.setSystemTime(new Date(y, m - 1, d, 9));
};
const load = (input: PlanInput, id = 1): Plan => {
  const plan = generatePlan(input);
  mockPlanData = { status: 'ready', data: planData({ vdot: input.vdot, active: { id, input, plan, sessionIds: {} } }), reload: jest.fn(async () => {}) };
  return plan;
};
const scrollTo = jest.mocked(ScrollView.prototype.scrollTo);
/** The number of the calendar week of `date`: hm starts in the week of Monday 14/12. */
const weekOf = (date: string) => Math.floor(daysBetween('2026-12-14', date) / 7) + 1;
/** iOS reports where the week's card is. */
const layout = (week: number, y: number) => fireEvent(screen.getByText(`Tuần ${week}`), 'layout', { nativeEvent: { layout: { x: 0, y, width: 300, height: 400 } } });

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  goTo(hm.today);
});
afterEach(() => jest.useRealTimers());

describe('PlanScreen', () => {
  it('shows the summary and every week', async () => {
    const plan = load(fm);
    await render(<PlanScreen />);
    expect(screen.getByRole('header', { name: 'Giáo án' })).toBeOnTheScreen();
    expect(screen.getByText('Marathon · Hai buổi chính mỗi tuần')).toBeOnTheScreen();
    expect(screen.getByText('Ngày đua 21/04/2027 · Mục tiêu 4:00:00')).toBeOnTheScreen();
    for (const { index } of mondayWeeks(plan)) expect(screen.getByText(`Tuần ${index}`)).toBeOnTheScreen();
    expect(screen.queryByText('Không có bài tập')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tạo giáo án' })).toBeNull();
  });

  it('tapping a session opens its day; a rest day is no button', async () => {
    const days = load(hm).weeks.flatMap((w) => w.sessions);
    const i = days.findIndex((s, n) => days[n + 1] && days[n + 1].date !== addDays(s.date, 1));
    await render(<PlanScreen />);
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`${formatDate(days[i].date)}, `) }));
    expect(mockRouter.navigate).toHaveBeenCalledWith(`/session/${days[i].date}`);
    mockRouter.navigate.mockClear();
    const rest = screen.getByLabelText(`${formatDate(addDays(days[i].date, 1))}, Nghỉ`);
    expect(rest).not.toHaveProp('accessibilityRole', 'button');
    await fireEvent.press(rest);
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  it('every session shows its zone letter, the race its flag, a rest day neither (A91, S8)', async () => {
    const sessions = load(fm).weeks.flatMap((w) => w.sessions);
    await render(<PlanScreen />);
    for (const zone of ['E', 'M', 'T', 'I', 'R'] as const) {
      expect(screen.queryAllByText(zone)).toHaveLength(sessions.filter((s) => barZone(s) === zone).length);
    }
    expect(mockSymbol.mock.calls.filter(([{ name }]) => name === 'flag.checkered')).toHaveLength(1);
  });

  it('says the goal time in words', async () => {
    load(hm);
    await render(<PlanScreen />);
    expect(screen.getByLabelText('Ngày đua 21/04/2027, Mục tiêu 1 giờ 45 phút')).toHaveTextContent('Ngày đua 21/04/2027 · Mục tiêu 1:45:00');
  });

  it('a week with no session says so (D5d)', async () => {
    const plan = load({ ...fm, raceDate: addDays(fm.today, 154), currentKmPerWeek: 5, longestRunKm: 5, vdot: 70 });
    await render(<PlanScreen />);
    expect(screen.getAllByText('Không có bài tập')).toHaveLength(mondayWeeks(plan).filter((w) => !w.sessions.length).length);
  });

  it('a day and its week show what was run, with a checkmark on the day', async () => {
    const plan = load(hm);
    const [{ date }] = plan.weeks[0].sessions;
    const active = { id: 1, input: hm, plan, sessionIds: { [date]: 7 } };
    mockPlanData.data = planData({ active });
    const view = await render(<PlanScreen />);
    expect(mockSymbol).not.toHaveBeenCalledWith(expect.objectContaining({ name: 'checkmark' }));
    mockPlanData = { ...mockPlanData, data: planData({ active, runs: [runLog({ date, sessionId: 7 })] }) };
    await view.rerender(<PlanScreen />);
    expect(screen.getByText('8,2 km')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: new RegExp(`${formatDate(date)}, .*, đã chạy 8,2 km$`) })).toBeOnTheScreen();
    expect(screen.getByText(/^Đã chạy 8,2\/\d+ km \(\d+%\)$/)).toBeOnTheScreen();
    expect(mockSymbol).toHaveBeenCalledWith(expect.objectContaining({ name: 'checkmark' }));
  });

  it('the planned km are grey and the run km white, as in the header of the week', async () => {
    const plan = load(hm);
    const [{ date }] = plan.weeks[0].sessions;
    mockPlanData.data = planData({ active: { id: 1, input: hm, plan, sessionIds: { [date]: 7 } }, runs: [runLog({ date, sessionId: 7 })] });
    // The Unistyles mock drops the variants: give each text the color of its tone.
    const tones = jest.spyOn(textStyles, 'useVariants').mockImplementation(((v: { tone?: string }) => ({ text: { color: v.tone === 'muted' ? dark.color.textMuted : dark.color.text } })) as never);
    await render(<PlanScreen />);
    tones.mockRestore();
    const row = within(screen.getByRole('button', { name: new RegExp(`${formatDate(date)}, .*, đã chạy 8,2 km$`) }));
    const [planned, run] = row.getAllByText(/ km$/);
    expect(planned).toHaveStyle({ color: dark.color.textMuted });
    expect(run).toHaveTextContent('8,2 km');
    expect(run).toHaveStyle({ color: dark.color.text });
  });

  it('the checkmark needs the run of the session; a day without a session but with a run opens too (B46, B47)', async () => {
    const plan = load(hm);
    const [{ date }] = plan.weeks[0].sessions;
    const before = addDays(hm.today, -2); // the Monday of the first week, before the plan
    mockPlanData.data = planData({ active: { id: 1, input: hm, plan, sessionIds: { [date]: 7 } }, runs: [runLog({ date }), runLog({ uuid: 'b', date: before })] });
    await render(<PlanScreen />);
    expect(screen.getAllByText('8,2 km')).toHaveLength(2);
    expect(mockSymbol).not.toHaveBeenCalledWith(expect.objectContaining({ name: 'checkmark' }));
    await fireEvent.press(screen.getByRole('button', { name: `${formatDate(before)}, Ngoài giáo án, đã chạy 8,2 km` }));
    expect(mockRouter.navigate).toHaveBeenCalledWith(`/session/${before}`);
    expect(screen.queryByRole('button', { name: new RegExp(`^${formatDate(addDays(before, 1))}, `) })).toBeNull();
  });

  it('scrolls the current week into view once, without an animation', async () => {
    const plan = load(hm);
    const week = plan.weeks[5];
    goTo(addDays(week.start, 2));
    const view = await render(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2400);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 2384, animated: false }); // a gap of space.md above the card
    await view.rerender(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2500);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('a second plan scrolls to its own current week: the tab stays mounted', async () => {
    const week = load(hm).weeks[5];
    goTo(addDays(week.start, 2));
    const view = await render(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2400);
    load({ ...hm, currentKmPerWeek: 50 }, 2); // same dates, so the same week is the current one
    await view.rerender(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2300);
    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 2284, animated: false });
  });

  it('loaded again after an error, it scrolls again: the list is a new one', async () => {
    const week = load(hm).weeks[5];
    goTo(addDays(week.start, 2));
    const ready = mockPlanData;
    const view = await render(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2400);
    mockPlanData = { ...ready, status: 'error', data: null };
    await view.rerender(<PlanScreen />);
    mockPlanData = ready;
    await view.rerender(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2400);
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  it('in front again in the next week, it scrolls to that week (B26)', async () => {
    const day = addDays(load(hm).weeks[5].start, 2);
    goTo(day);
    const appState = jest.spyOn(AppState, 'addEventListener');
    await render(<PlanScreen />);
    await layout(weekOf(day), 2400);
    const next = weekOf(day) + 1;
    const card = screen.getByText(`Tuần ${next}`);
    goTo(addDays(day, 7));
    await act(async () => appState.mock.calls.forEach(([event, listener]) => event === 'change' && listener('active')));
    // iOS says where a card is when it appears, not when somebody starts to ask: the card has to be a new one.
    expect(card).not.toBeOnTheScreen();
    await layout(next, 2900);
    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 2884, animated: false });
    await layout(next, 3000);
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  it('stays at the top, summary in view, when the first week is the current one', async () => {
    load(hm);
    await render(<PlanScreen />);
    await layout(1, 200);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('no plan: offers to create one', async () => {
    load(hm);
    mockPlanData.data = { vdot: 50, active: null, profile: null };
    await render(<PlanScreen />);
    expect(screen.getByText('Chưa có giáo án')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tạo giáo án' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan');
  });

  it('loading, then a failed load with a retry', async () => {
    mockPlanData = { status: 'loading', data: null, reload: jest.fn(async () => {}) };
    const view = await render(<PlanScreen />);
    expect(screen.getByText('Đang tải…')).toBeOnTheScreen();
    mockPlanData = { ...mockPlanData, status: 'error' };
    await view.rerender(<PlanScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
  });
});
