import { addDays, formatPace, generatePlan, pacesForVdot, type Plan, type PlanInput, type RunLog } from '@paceplan/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { reloadAsync, useUpdates } from 'expo-updates';
import { AccessibilityInfo, AppState } from 'react-native';

import { sessionTitle } from '@/components';
import { planData, runLog } from '@/data/testData';
import i18n from '@/i18n';
import { formatDate } from '@/i18n/formatDate';

import TodayScreen from '../TodayScreen';

const mockRouter = { navigate: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));
let mockHealth: { available: boolean; connection: string; error?: string | null };
jest.mock('@/data/HealthSyncProvider', () => ({ useHealthSync: () => mockHealth }));

const hm: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-21', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+',
};
const fm: PlanInput = { ...hm, goal: 'FM', goalTimeS: 14400, fastWorkouts6w: true, fmPlan: '2Q' };

const goTo = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  jest.setSystemTime(new Date(y, m - 1, d, 9));
};
const load = (input: PlanInput, vdot: number | null = input.vdot): Plan => {
  const plan = generatePlan(input);
  mockPlanData = { status: 'ready', data: planData({ vdot, vdotHistory: vdot === null ? [] : [{ id: 1, vdot, appliedOn: '2026-01-01', result: null }], active: { id: 1, input, plan, sessionIds: {} } }), reload: jest.fn(async () => {}) };
  return plan;
};
/** First quality session with a T step: T shows one pace. */
const firstT = (plan: Plan) => {
  for (const week of plan.weeks)
    for (const session of week.sessions) if (session.kind === 'quality' && session.steps.some((s) => s.zone === 'T')) return { week, session };
  throw new Error('no T session');
};
const tPace = (vdot: number) => formatPace(pacesForVdot(vdot).T);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockHealth = { available: true, connection: 'none' };
  jest.mocked(useUpdates).mockReturnValue({ isUpdatePending: false } as never);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('TodayScreen', () => {
  it('2Q in its first 6 weeks shows paces at VDOT − 2, not the current VDOT', async () => {
    const { week, session } = firstT(load(fm));
    expect(week.vdot).toBe(48);
    goTo(session.date);
    await render(<TodayScreen />);
    expect(screen.getByRole('header', { name: 'Hôm nay' })).toBeOnTheScreen();
    expect(screen.getAllByText(tPace(48)).length).toBeGreaterThan(0);
    expect(screen.queryByText(tPace(50))).toBeNull();
    expect(screen.queryByText(/28°C/)).toBeNull(); // it is in the session
    for (const part of [screen.getByRole('button', { name: new RegExp(`^${sessionTitle(session, i18n.t).replace(/[()]/g, '\\$&')}, `) }), screen.getAllByText(tPace(48))[0]]) {
      mockRouter.navigate.mockClear();
      await fireEvent.press(part); // anywhere on the card
      expect(mockRouter.navigate).toHaveBeenCalledWith(`/session/${session.date}`);
    }
    expect(screen.queryByRole('button', { name: 'Tạo giáo án' })).toBeNull();
  });

  it.each([
    ['the current VDOT when the week has none', 52, 52],
    ['the plan input when there is no current VDOT', null, 50],
  ])('uses %s', async (_n, vdot, shown) => {
    goTo(firstT(load(hm, vdot)).session.date);
    await render(<TodayScreen />);
    expect(screen.getAllByText(tPace(shown)).length).toBeGreaterThan(0);
  });

  it('takes the VDOT in force on the day of the session, not the newest', async () => {
    const { session } = firstT(load(hm, 52));
    mockPlanData.data = { ...mockPlanData.data, vdotHistory: [
      { id: 2, vdot: 52, appliedOn: addDays(session.date, 1), result: null },
      { id: 1, vdot: 50, appliedOn: '2026-01-01', result: null },
    ] };
    goTo(session.date);
    await render(<TodayScreen />);
    expect(screen.getAllByText(tPace(50)).length).toBeGreaterThan(0);
    expect(screen.queryByText(tPace(52))).toBeNull();
  });

  it('a rest day shows the next session', async () => {
    const plan = load(hm);
    const dates = plan.weeks.flatMap((w) => w.sessions);
    const next = dates.find((s, i) => i > 0 && addDays(dates[i - 1].date, 1) < s.date);
    if (!next) throw new Error('no rest day');
    goTo(addDays(next.date, -1));
    await render(<TodayScreen />);
    expect(screen.getByRole('header', { name: 'Hôm nay nghỉ' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Bài tiếp theo' })).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Bài hôm nay' })).toBeNull();
    expect(screen.getByText(formatDate(next.date))).toBeOnTheScreen();
    await fireEvent.press(screen.getByText(sessionTitle(next, i18n.t)));
    expect(mockRouter.navigate).toHaveBeenCalledWith(`/session/${next.date}`);
  });

  it('the week strip shows Monday to Sunday; a day with a session opens it, a rest day does nothing', async () => {
    const plan = load(hm);
    goTo('2027-01-13'); // a Wednesday
    await render(<TodayScreen />);
    expect(screen.getByText(/^Tuần 5 · Tổng: \d+ km$/)).toBeOnTheScreen();
    const dates = Array.from({ length: 7 }, (_, i) => addDays('2027-01-11', i));
    const withRun = new Set(plan.weeks.flatMap((w) => w.sessions).map((s) => s.date));
    expect(dates.filter((d) => withRun.has(d)).length).toBeGreaterThan(2);
    for (const date of dates) {
      const day = screen.getByLabelText(new RegExp(`^(Hôm nay, )?${formatDate(date)}, `), { exact: false });
      mockRouter.navigate.mockClear();
      await fireEvent.press(day);
      if (withRun.has(date)) expect(mockRouter.navigate).toHaveBeenCalledWith(`/session/${date}`);
      else expect(mockRouter.navigate).not.toHaveBeenCalled();
    }
  });

  it('race day', async () => {
    load(hm);
    goTo(hm.raceDate);
    await render(<TodayScreen />);
    expect(screen.getByRole('button', { name: 'Ngày đua, Thứ Tư 21 tháng 4, 21,1 km' })).toBeOnTheScreen();
  });

  it('left open overnight: the next day shows when the app comes to the front (Review Focus 2)', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    const days = load(hm).weeks.flatMap((w) => w.sessions);
    const i = days.findIndex((s, n) => days[n + 1]?.date === addDays(s.date, 1));
    goTo(days[i].date);
    await render(<TodayScreen />);
    expect(screen.getByText(formatDate(days[i].date))).toBeOnTheScreen();
    goTo(days[i + 1].date);
    await act(async () => listen.mock.calls.forEach(([, onChange]) => onChange('active')));
    expect(screen.getByText(formatDate(days[i + 1].date))).toBeOnTheScreen();
    expect(screen.queryByText(formatDate(days[i].date))).toBeNull();
    expect(screen.getByRole('header', { name: 'Hôm nay' })).toBeOnTheScreen();
  });

  it('a new version that is pending while the plan loads is announced only once its banner shows', async () => {
    load(hm);
    const ready = mockPlanData;
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    jest.mocked(useUpdates).mockReturnValue({ isUpdatePending: true } as never);
    mockPlanData = { ...ready, status: 'loading', data: null };
    const view = await render(<TodayScreen />);
    expect(announce).not.toHaveBeenCalled();
    mockPlanData = ready;
    await view.rerender(<TodayScreen />);
    expect(announce.mock.calls).toEqual([['Có bản mới']]);
  });

  it('a downloaded new version shows a banner, and its button restarts the app into it (owner 2026-12-20)', async () => {
    const plan = load(hm);
    goTo(plan.weeks[0].sessions[0].date);
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    const view = await render(<TodayScreen />);
    expect(screen.queryByText('Có bản mới')).toBeNull();
    expect(announce).not.toHaveBeenCalled(); // a quiet load

    jest.mocked(useUpdates).mockReturnValue({ isUpdatePending: true } as never);
    await view.rerender(<TodayScreen />);
    expect(screen.getByText('Có bản mới')).toBeOnTheScreen();
    await view.rerender(<TodayScreen />);
    expect(announce.mock.calls).toEqual([['Có bản mới']]);
    expect(reloadAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Cập nhật' }));
    expect(reloadAsync).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['no plan', 'Chưa có giáo án', () => (mockPlanData = { ...mockPlanData, data: planData({ vdot: 50 }) })],
    ['a finished plan', 'Giáo án đã kết thúc.', () => goTo(addDays(hm.raceDate, 1))],
  ])('%s offers to create one, without a session', async (_n, text, setUp) => {
    load(hm);
    setUp();
    await render(<TodayScreen />);
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Bài hôm nay' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Tạo giáo án' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan');
  });

  it('a finished plan with Apple Health connected says why new runs do not come (B25)', async () => {
    mockHealth.connection = 'on';
    load(hm);
    goTo(hm.raceDate);
    const view = await render(<TodayScreen />);
    expect(screen.queryByText(/Giáo án đã kết thúc/)).toBeNull(); // the race itself is synced
    await view.unmount();
    goTo(addDays(hm.raceDate, 1));
    await render(<TodayScreen />);
    expect(screen.getByText('Giáo án đã kết thúc. Buổi chạy mới sẽ được đồng bộ khi bạn tạo giáo án mới.')).toBeOnTheScreen();
  });

  describe('the offer to connect Apple Health', () => {
    const offer = () => screen.queryByRole('button', { name: /Kết nối Apple Health/ });

    it('opens its screen', async () => {
      goTo(load(hm).weeks[0].sessions[0].date);
      await render(<TodayScreen />);
      expect(screen.getByText('Tự động lấy buổi chạy từ đồng hồ')).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: /Kết nối Apple Health/ }));
      expect(mockRouter.navigate).toHaveBeenCalledWith('/apple-health');
    });

    it.each([
      ['after "Để sau"', { available: true, connection: 'later' }],
      ['once connected', { available: true, connection: 'on' }],
      ['on a device without Apple Health', { available: false, connection: 'none' }],
    ])('is not there %s', async (_n, health) => {
      mockHealth = health;
      goTo(load(hm).weeks[0].sessions[0].date);
      await render(<TodayScreen />);
      expect(screen.getByRole('header', { name: 'Bài hôm nay' })).toBeOnTheScreen();
      expect(offer()).toBeNull();
    });

    it('is not there without a plan', async () => {
      load(hm);
      mockPlanData.data = planData({ vdot: 50 });
      await render(<TodayScreen />);
      expect(screen.getByText('Chưa có giáo án')).toBeOnTheScreen();
      expect(offer()).toBeNull();
    });
  });

  describe('a sync that failed (A106)', () => {
    const FAILED = 'Chưa đồng bộ được với Apple Health.';

    it.each(['failed', 'network'])('is told, and a tap opens Apple Health: %s', async (error) => {
      mockHealth = { available: true, connection: 'on', error };
      goTo(load(hm).weeks[0].sessions[0].date);
      await render(<TodayScreen />);
      await fireEvent.press(screen.getByRole('button', { name: FAILED }));
      expect(mockRouter.navigate).toHaveBeenCalledWith('/apple-health');
    });

    it.each([
      ['a sync that worked', { available: true, connection: 'on', error: null }],
      ['a connection that failed: that is told where the runner asked for it', { available: true, connection: 'none', error: 'failed' }],
    ])('is not there after %s', async (_n, health) => {
      mockHealth = health;
      goTo(load(hm).weeks[0].sessions[0].date);
      await render(<TodayScreen />);
      expect(screen.queryByText(FAILED)).toBeNull();
    });
  });

  describe('the runs of today', () => {
    const list = () => screen.queryByRole('header', { name: 'Buổi chạy hôm nay' });
    /** Opens Today on the plan's first session, or another day, with these runs; sessions have the ids 100, 101… */
    const open = async (runs: (first: string) => Partial<RunLog>[], day = (plan: Plan) => plan.weeks[0].sessions[0].date) => {
      const plan = load(hm);
      const today = day(plan);
      const sessionIds = Object.fromEntries(plan.weeks.flatMap((w) => w.sessions).map((s, i) => [s.date, 100 + i]));
      mockPlanData.data = planData({ vdot: 50, runs: runs(today).map(runLog), active: { id: 1, input: hm, plan, sessionIds } });
      goTo(today);
      await render(<TodayScreen />);
      return today;
    };

    it('are listed last, in the order they were run, without those of other days; a tap opens one', async () => {
      const today = await open((date) => [
        { uuid: 'y', date: addDays(date, -1), distanceM: 3000 },
        { uuid: 'a', date, distanceM: 5000 },
        { uuid: 'b', date, distanceM: 5200 },
      ]);
      expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual([
        'Hôm nay', expect.stringMatching(/^Tuần 1 · /), 'Bài hôm nay', 'Buổi chạy hôm nay',
      ]);
      expect(screen.getAllByText(/ km · 45 phút$/).map((x) => x.props.children)).toEqual(['5 km · 45 phút', '5,2 km · 45 phút']);
      expect(screen.getByText(formatDate(today))).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: /^5,2 km, 45 phút, 06:12, / }));
      expect(mockRouter.navigate).toHaveBeenCalledWith('/run/b');
    });

    it('asks nothing: the runner chooses in the session', async () => {
      await open((date) => [{ uuid: 'a', date }, { uuid: 'b', date }]);
      expect(screen.queryByText('Buổi chạy mới')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Đúng buổi này' })).toBeNull();
    });

    it('the week strip shows the day as run once a run is matched; the week counts every run', async () => {
      const date = await open((d) => [{ uuid: 'a', date: d, distanceM: 8000, sessionId: 100 }, { uuid: 'b', date: d, distanceM: 2000 }]);
      const day = screen.getByRole('button', { name: new RegExp(`${formatDate(date)}, .*, đã ghép với một buổi chạy, đã chạy 10 km$`) });
      expect(within(day).getByText('10')).toBeOnTheScreen(); // the number alone: " km" does not fit the column at large text
      expect(screen.getByText(/^Đã chạy 10\/\d+ km \(\d+%\)$/)).toBeOnTheScreen();
      expect(screen.getByLabelText(/^Đã chạy 10 trên \d+ km \(\d+ phần trăm\)$/)).toBeOnTheScreen();
    });

    it('a day of the strip without a session opens too once it has a run', async () => {
      const plan = load(hm);
      const days = new Set(plan.weeks.flatMap((w) => w.sessions).map((s) => s.date));
      const rest = Array.from({ length: 7 }, (_, i) => addDays('2027-01-11', i)).find((d) => !days.has(d)) ?? '';
      mockPlanData.data = planData({ vdot: 50, runs: [runLog({ date: rest, distanceM: 5000 })], active: { id: 1, input: hm, plan, sessionIds: {} } });
      goTo('2027-01-17');
      await render(<TodayScreen />);
      await fireEvent.press(screen.getByRole('button', { name: `${rest === '2027-01-17' ? 'Hôm nay, ' : ''}${formatDate(rest)}, Nghỉ, đã chạy 5 km` }));
      expect(mockRouter.navigate).toHaveBeenCalledWith(`/session/${rest}`);
    });

    it('a day without a run has no list', async () => {
      await open((date) => [{ uuid: 'y', date: addDays(date, -1) }]);
      expect(screen.getByRole('header', { name: 'Bài hôm nay' })).toBeOnTheScreen();
      expect(list()).toBeNull();
    });

    it('a rest day lists its runs too', async () => {
      await open(
        (date) => [{ date }],
        (plan) => {
          const days = new Set(plan.weeks.flatMap((w) => w.sessions).map((s) => s.date));
          return Array.from({ length: 14 }, (_, i) => addDays(hm.today, i)).filter((d) => !days.has(d))[0];
        },
      );
      expect(screen.getByRole('header', { name: 'Hôm nay nghỉ' })).toBeOnTheScreen();
      expect(list()).toBeOnTheScreen();
    });
  });

  it('loading, then a failed load with a retry', async () => {
    mockPlanData = { status: 'loading', data: null, reload: jest.fn(async () => {}) };
    const view = await render(<TodayScreen />);
    expect(screen.getByText('Đang tải…')).toBeOnTheScreen();
    mockPlanData = { ...mockPlanData, status: 'error' };
    await view.rerender(<TodayScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
  });
});
