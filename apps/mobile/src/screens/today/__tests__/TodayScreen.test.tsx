import { addDays, formatPace, generatePlan, pacesForVdot, type Plan, type PlanInput, type RunLog } from '@paceplan/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { sessionTitle } from '@/components';
import { linkRuns } from '@/data/runsApi';
import { planData, runLog } from '@/data/testData';
import i18n from '@/i18n';
import { formatDate } from '@/i18n/formatDate';
import { track } from '@/monitoring/analytics';

import TodayScreen from '../TodayScreen';

const mockRouter = { navigate: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/auth/SessionProvider', () => ({ useSession: () => ({ session: { user: { id: 'u1' } } }) }));
jest.mock('@/data/runsApi', () => ({ linkRuns: jest.fn() }));
jest.mock('@/monitoring/analytics', () => ({ track: jest.fn() }));
const link = jest.mocked(linkRuns);
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));
let mockHealth: { available: boolean; connection: string; syncing?: boolean };
jest.mock('@/data/HealthSyncProvider', () => ({ useHealthSync: () => mockHealth }));

const HEAT = 'Trên 28°C, chạy theo cảm giác, không theo pace.';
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
    expect(screen.getByText(HEAT)).toBeOnTheScreen();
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
    expect(screen.getByRole('header', { name: 'Buổi tiếp theo' })).toBeOnTheScreen();
    expect(screen.getByText(formatDate(next.date))).toBeOnTheScreen();
    expect(screen.getByText(sessionTitle(next, i18n.t))).toBeOnTheScreen();
    expect(screen.getByText(HEAT)).toBeOnTheScreen();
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
    expect(screen.getByRole('header', { name: 'Ngày đua, Thứ Tư 21 tháng 4, 21,1 km' })).toBeOnTheScreen();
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

  it.each([
    ['no plan', 'Chưa có giáo án', () => (mockPlanData = { ...mockPlanData, data: planData({ vdot: 50 }) })],
    ['a finished plan', 'Giáo án đã kết thúc.', () => goTo(addDays(hm.raceDate, 1))],
  ])('%s offers to create one, without the heat note', async (_n, text, setUp) => {
    load(hm);
    setUp();
    await render(<TodayScreen />);
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.queryByText(HEAT)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Tạo giáo án' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan');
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
      expect(screen.getByText(HEAT)).toBeOnTheScreen();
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

  describe('a synced run on a session day', () => {
    const YES = 'Đúng buổi này';
    const NO = 'Không phải';
    const FAILED = 'Không lưu được. Thử lại nhé.';
    const button = (name: string) => screen.getByRole('button', { name });
    const card = () => screen.queryByRole('header', { name: 'Buổi chạy mới' });

    /** One run per date; a write that works is in the data after the reload, as with the real server. */
    const loadRuns = (pick: (plan: Plan) => string[], today?: string) => {
      const plan = load(hm);
      const sessions = plan.weeks.flatMap((w) => w.sessions);
      const sessionIds = Object.fromEntries(sessions.map((s, i) => [s.date, 100 + i]));
      const dates = pick(plan);
      let stored = dates.map((date, i) => runLog({ uuid: `run-${i}`, date, distanceM: 8000 + i * 100 }));
      const data = () => planData({ vdot: 50, runs: stored, active: { id: 1, input: hm, plan, sessionIds } });
      mockPlanData = { status: 'ready', data: data(), reload: jest.fn(async () => void (mockPlanData = { ...mockPlanData, data: data() })) };
      link.mockImplementation(async (_userId, runs: RunLog[]) => {
        stored = stored.map((r) => runs.find((x) => x.uuid === r.uuid) ?? r);
        return { ok: true };
      });
      goTo(today ?? dates[dates.length - 1]);
      const spokenSession = (date: string) => sessions.filter((s) => s.date === date).map((s) => `${sessionTitle(s, i18n.t)}, ${formatDate(date)}`)[0];
      return { runs: stored, sessionIds, spokenSession };
    };
    const firstDates = (n: number) => (plan: Plan) => plan.weeks.flatMap((w) => w.sessions).slice(0, n).map((s) => s.date);

    it('is offered for that session; "Đúng buổi này" stores the match', async () => {
      const { runs, sessionIds, spokenSession } = loadRuns(firstDates(1));
      const [run] = runs;
      await render(<TodayScreen />);
      expect(card()).toBeOnTheScreen();
      expect(screen.getByText('8 km · 45 phút')).toBeOnTheScreen();
      expect(screen.getByLabelText(spokenSession(run.date))).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: /Xác nhận cả/ })).toBeNull();
      await fireEvent.press(button(YES));
      expect(link).toHaveBeenCalledTimes(1);
      expect(link).toHaveBeenCalledWith('u1', [{ ...run, sessionId: sessionIds[run.date] }]);
      expect(track).toHaveBeenCalledTimes(1);
      expect(track).toHaveBeenCalledWith('session_matched');
      expect(card()).toBeNull();
    });

    it('once confirmed, the week strip shows the day as run; the week counts it before too', async () => {
      const [run] = loadRuns(firstDates(1)).runs;
      await render(<TodayScreen />);
      expect(screen.getByText(/^Đã chạy 8\/\d+ km \(\d+%\)$/)).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: /đã chạy/ })).toBeNull();
      await fireEvent.press(button(YES));
      const day = screen.getByRole('button', { name: new RegExp(`${formatDate(run.date)}, .*, đã chạy 8 km$`) });
      expect(within(day).getByText('8')).toBeOnTheScreen(); // the number alone: " km" does not fit the column at large text
      expect(screen.getByText(/^Đã chạy 8\/\d+ km \(\d+%\)$/)).toBeOnTheScreen();
    });

    it('"Không phải" stores it as a free run and counts no match', async () => {
      const [run] = loadRuns(firstDates(1)).runs;
      await render(<TodayScreen />);
      await fireEvent.press(button(NO));
      expect(link).toHaveBeenCalledWith('u1', [{ ...run, sessionId: null, freeRun: true }]);
      expect(track).not.toHaveBeenCalled();
      expect(card()).toBeNull();
    });

    it('25 unanswered runs: the newest is shown, and one tap confirms them all (Review Focus 4)', async () => {
      const { runs, sessionIds, spokenSession } = loadRuns(firstDates(25));
      const newest = runs[24];
      await render(<TodayScreen />);
      expect(screen.getByLabelText(spokenSession(newest.date))).toBeOnTheScreen();
      expect(screen.getByText('10,4 km · 45 phút')).toBeOnTheScreen();
      await fireEvent.press(button('Xác nhận cả 25 buổi'));
      expect(link).toHaveBeenCalledTimes(1);
      const rows = link.mock.calls[0][1];
      expect(rows).toHaveLength(25);
      expect(rows).toEqual(expect.arrayContaining(runs.map((r) => ({ ...r, sessionId: sessionIds[r.date] }))));
      expect(track).toHaveBeenCalledTimes(1);
      expect(card()).toBeNull();
    });

    it('after one answer the next run is offered and can be answered too', async () => {
      const { runs, sessionIds } = loadRuns(firstDates(3));
      await render(<TodayScreen />);
      await fireEvent.press(button(YES));
      expect(button('Xác nhận cả 2 buổi')).toBeOnTheScreen();
      await fireEvent.press(button(YES));
      expect(link).toHaveBeenCalledTimes(2);
      expect(link).toHaveBeenLastCalledWith('u1', [{ ...runs[1], sessionId: sessionIds[runs[1].date] }]);
      expect(track).toHaveBeenCalledTimes(2);
      await fireEvent.press(button(NO));
      expect(link).toHaveBeenLastCalledWith('u1', [{ ...runs[0], freeRun: true }]);
      expect(card()).toBeNull();
    });

    it('takes no other answer until the data is loaded again', async () => {
      loadRuns(firstDates(3));
      const reload = mockPlanData.reload.getMockImplementation();
      let finish = () => {};
      mockPlanData.reload.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = () => void reload?.().then(resolve))));
      await render(<TodayScreen />);
      const yes = button(YES);
      await act(async () => {
        void fireEvent.press(yes);
        void fireEvent.press(yes); // a double tap, before `saving` is drawn
      });
      for (const name of [YES, NO, 'Xác nhận cả 3 buổi']) {
        expect(button(name)).toBeDisabled();
        if (name === YES) expect(button(name)).toBeBusy();
        else expect(button(name)).not.toBeBusy();
        await fireEvent.press(button(name));
      }
      expect(link).toHaveBeenCalledTimes(1);
      await act(async () => finish());
      expect(button(YES)).toBeEnabled();
      await fireEvent.press(button(YES));
      expect(link).toHaveBeenCalledTimes(2);
    });

    it.each([NO, 'Xác nhận cả 3 buổi'])('only the tapped button shows progress: "%s"', async (name) => {
      loadRuns(firstDates(3));
      link.mockReturnValueOnce(new Promise(() => {}));
      await render(<TodayScreen />);
      const target = button(name);
      await act(async () => void fireEvent.press(target));
      expect([YES, NO, 'Xác nhận cả 3 buổi'].filter((n) => button(n).props.accessibilityState.busy)).toEqual([name]);
    });

    it('during a sync no answer is taken: the sync may just have deleted the run', async () => {
      loadRuns(firstDates(3));
      mockHealth = { ...mockHealth, syncing: true };
      const view = await render(<TodayScreen />);
      for (const name of [YES, NO, 'Xác nhận cả 3 buổi']) {
        expect(button(name)).toBeDisabled();
        expect(button(name)).not.toBeBusy();
        await fireEvent.press(button(name));
      }
      expect(link).not.toHaveBeenCalled();
      mockHealth = { ...mockHealth, syncing: false };
      await view.rerender(<TodayScreen />);
      await fireEvent.press(button(YES));
      expect(link).toHaveBeenCalledTimes(1);
    });

    it('an error is gone once the card shows another run, and does not come back with the first one', async () => {
      const { runs } = loadRuns(firstDates(2));
      const show = (shown: RunLog[]) => (mockPlanData = { ...mockPlanData, data: { ...mockPlanData.data, runs: shown } });
      show([runs[0]]);
      link.mockResolvedValueOnce({ ok: false, error: 'network' });
      const view = await render(<TodayScreen />);
      await fireEvent.press(button(YES));
      const OFFLINE = 'Không có kết nối mạng. Kiểm tra mạng rồi thử lại.';
      expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
      show(runs); // a newer run arrived
      await view.rerender(<TodayScreen />);
      expect(card()).toBeOnTheScreen();
      expect(screen.queryByText(OFFLINE)).toBeNull();
      show([runs[0]]);
      await view.rerender(<TodayScreen />);
      expect(screen.queryByText(OFFLINE)).toBeNull();
    });

    it('an error that ends after the card changed is not shown on the new run', async () => {
      const { runs } = loadRuns(firstDates(2));
      mockPlanData = { ...mockPlanData, data: { ...mockPlanData.data, runs: [runs[0]] } };
      link.mockResolvedValueOnce({ ok: false, error: 'failed' }); // the reload that follows brings the newer run
      await render(<TodayScreen />);
      await fireEvent.press(button(YES));
      expect(button('Xác nhận cả 2 buổi')).toBeOnTheScreen();
      expect(screen.queryByText(FAILED)).toBeNull();
    });

    it('a refused save shows the error and keeps the card; the retry counts one match', async () => {
      const { runs, sessionIds } = loadRuns(firstDates(1));
      link.mockResolvedValueOnce({ ok: false, error: 'failed' });
      await render(<TodayScreen />);
      await fireEvent.press(button(YES));
      expect(screen.getByText(FAILED)).toBeOnTheScreen();
      expect(card()).toBeOnTheScreen();
      expect(track).not.toHaveBeenCalled();
      await fireEvent.press(button(YES));
      expect(link).toHaveBeenLastCalledWith('u1', [{ ...runs[0], sessionId: sessionIds[runs[0].date] }]);
      expect(track).toHaveBeenCalledTimes(1);
      expect(card()).toBeNull();
    });

    it('a run on a rest day shows no card', async () => {
      loadRuns((plan) => {
        const days = new Set(plan.weeks.flatMap((w) => w.sessions).map((s) => s.date));
        return Array.from({ length: 14 }, (_, i) => addDays(hm.today, i)).filter((d) => !days.has(d)).slice(0, 1);
      });
      await render(<TodayScreen />);
      expect(screen.getByRole('header', { name: 'Hôm nay nghỉ' })).toBeOnTheScreen();
      expect(card()).toBeNull();
    });

    it.each([
      ['with an unanswered run still asks', 1, true],
      ['without one does not', 0, false],
    ])('a finished plan %s', async (_n, count, shown) => {
      loadRuns(firstDates(count), addDays(hm.raceDate, 1));
      await render(<TodayScreen />);
      expect(screen.getByText('Giáo án đã kết thúc.')).toBeOnTheScreen();
      expect(card() !== null).toBe(shown);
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
