import { act, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState, Text, type AppStateStatus } from 'react-native';

import { storedSession } from '@/auth/supabase';

import { getPendingResult, setPendingResult } from '../pendingResult';
import { getPlanDraft, patchPlanDraft } from '../planDraft';
import { loadPlanData } from '../planApi';
import { addTried, clearTried, getTried } from '../triedResults';
import { PlanDataProvider, usePlanData } from '../PlanDataProvider';
import { planData } from '../testData';

jest.mock('../planApi', () => ({ loadPlanData: jest.fn() }));
const load = jest.mocked(loadPlanData);
const EMPTY = planData();

const wrapper = (userId: string | null) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <PlanDataProvider userId={userId}>{children}</PlanDataProvider>;
  };

beforeEach(() => jest.clearAllMocks());

describe('usePlanData', () => {
  it('is loading, then ready with the data', async () => {
    let finish: (v: Awaited<ReturnType<typeof loadPlanData>>) => void = () => {};
    load.mockReturnValue(new Promise((r) => (finish = r)));
    const { result } = await renderHook(() => usePlanData(), {
      wrapper: wrapper('u1'),
    });
    expect(result.current.status).toBe('loading');
    await act(async () => finish({ ok: true, data: EMPTY }));
    expect(result.current).toMatchObject({ status: 'ready', data: EMPTY });
  });

  it('reload reads again', async () => {
    load.mockResolvedValueOnce({ ok: true, data: EMPTY }).mockResolvedValueOnce({ ok: true, data: planData({ vdot: 52 }) });
    const { result } = await renderHook(() => usePlanData(), {
      wrapper: wrapper('u1'),
    });
    await act(() => result.current.reload());
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current.data).toEqual(planData({ vdot: 52 }));
  });

  it('only the newest reload writes: one that started earlier and ends later is dropped', async () => {
    load.mockResolvedValueOnce({ ok: true, data: EMPTY });
    const { result } = await renderHook(() => usePlanData(), { wrapper: wrapper('u1') });
    const finish: ((v: Awaited<ReturnType<typeof loadPlanData>>) => void)[] = [];
    load.mockImplementation(() => new Promise((r) => finish.push(r)));
    await act(async () => {
      void result.current.reload();
      void result.current.reload();
    });
    await act(async () => finish[1]({ ok: true, data: planData({ vdot: 52 }) }));
    expect(result.current.data?.vdot).toBe(52);
    await act(async () => finish[0]({ ok: true, data: planData({ vdot: 45 }) }));
    expect(result.current.data?.vdot).toBe(52);
  });

  it('a reload during the first load wins over it, whichever ends first', async () => {
    const finish: ((v: Awaited<ReturnType<typeof loadPlanData>>) => void)[] = [];
    load.mockImplementation(() => new Promise((r) => finish.push(r)));
    const { result } = await renderHook(() => usePlanData(), { wrapper: wrapper('u1') });
    await act(async () => void result.current.reload());
    await act(async () => finish[1]({ ok: true, data: planData({ vdot: 52 }) }));
    await act(async () => finish[0]({ ok: true, data: planData({ vdot: 45 }) }));
    expect(result.current).toMatchObject({ status: 'ready', data: { vdot: 52 } });
  });

  it('a failed load is an error', async () => {
    load.mockResolvedValue({ ok: false, error: 'network' });
    const { result } = await renderHook(() => usePlanData(), {
      wrapper: wrapper('u1'),
    });
    expect(result.current.status).toBe('error');
  });

  it('a retry after a failed load shows loading again, so the tap is seen to do something', async () => {
    load.mockResolvedValueOnce({ ok: false, error: 'network' });
    const { result } = await renderHook(() => usePlanData(), { wrapper: wrapper('u1') });
    let finish: (v: Awaited<ReturnType<typeof loadPlanData>>) => void = () => {};
    load.mockReturnValueOnce(new Promise((r) => (finish = r)));
    await act(async () => void result.current.reload());
    expect(result.current.status).toBe('loading');
    await act(async () => finish({ ok: true, data: EMPTY }));
    expect(result.current.status).toBe('ready');
  });

  it('a load without an answer gives up after 15 s, and the retry loads (A26)', async () => {
    jest.useFakeTimers();
    try {
      load.mockReturnValueOnce(new Promise(() => {}));
      const { result } = await renderHook(() => usePlanData(), { wrapper: wrapper('u1') });
      await act(() => jest.advanceTimersByTimeAsync(14_900));
      expect(result.current.status).toBe('loading');
      await act(() => jest.advanceTimersByTimeAsync(200));
      expect(result.current.status).toBe('error');
      load.mockResolvedValueOnce({ ok: true, data: EMPTY });
      await act(() => result.current.reload());
      expect(result.current).toMatchObject({ status: 'ready', data: EMPTY });
    } finally {
      jest.useRealTimers();
    }
  });

  it('a failed reload keeps the loaded data, and the next good one replaces it (A29)', async () => {
    load.mockResolvedValueOnce({ ok: true, data: planData({ vdot: 45 }) });
    const { result } = await renderHook(() => usePlanData(), { wrapper: wrapper('u1') });
    load.mockResolvedValueOnce({ ok: false, error: 'network' });
    await act(() => result.current.reload());
    expect(result.current).toMatchObject({ status: 'ready', data: { vdot: 45 } });
    load.mockResolvedValueOnce({ ok: true, data: planData({ vdot: 52 }) });
    await act(() => result.current.reload());
    expect(result.current).toMatchObject({ status: 'ready', data: { vdot: 52 } });
  });

  it('after a confirmed write, data known to be old does not stay: a failed reload is the load error, and the retry loads', async () => {
    load.mockResolvedValueOnce({ ok: true, data: EMPTY });
    const { result } = await renderHook(() => usePlanData(), { wrapper: wrapper('u1') });
    load.mockResolvedValueOnce({ ok: false, error: 'network' });
    await act(() => result.current.reload({ saved: true }));
    expect(result.current).toMatchObject({ status: 'error', data: null });
    load.mockResolvedValueOnce({ ok: true, data: planData({ vdot: 52 }) });
    await act(() => result.current.reload());
    expect(result.current).toMatchObject({ status: 'ready', data: { vdot: 52 } });
    // Loaded again: the write is on screen, so the next failure keeps it.
    load.mockResolvedValueOnce({ ok: false, error: 'network' });
    await act(() => result.current.reload());
    expect(result.current).toMatchObject({ status: 'ready', data: { vdot: 52 } });
  });

  it('a sync that reloads during the reload after a write does not hide that the data is old', async () => {
    load.mockResolvedValueOnce({ ok: true, data: EMPTY });
    const { result } = await renderHook(() => usePlanData(), { wrapper: wrapper('u1') });
    load.mockResolvedValue({ ok: false, error: 'network' });
    await act(async () => {
      void result.current.reload({ saved: true });
      void result.current.reload();
    });
    expect(result.current.status).toBe('error');
  });

  describe('two reloads at once', () => {
    type Loaded = Awaited<ReturnType<typeof loadPlanData>>;
    const FAILED: Loaded = { ok: false, error: 'network' };
    const ready = (vdot: number): Loaded => ({ ok: true, data: planData({ vdot }) });
    /** Loaded with VDOT 45, then two reloads, `true` for one after a confirmed write. */
    const twoReloads = async (first: boolean, second: boolean) => {
      load.mockResolvedValueOnce(ready(45));
      const { result } = await renderHook(() => usePlanData(), { wrapper: wrapper('u1') });
      const finish: ((v: Loaded) => void)[] = [];
      load.mockImplementation(() => new Promise((r) => finish.push(r)));
      await act(async () => {
        void result.current.reload({ saved: first });
        void result.current.reload({ saved: second });
      });
      return { now: () => [result.current.status, result.current.data?.vdot], end: (i: number, v: Loaded) => act(async () => finish[i](v)) };
    };

    it.each([[true], [false]])('the first (after a write: %s) works and the second fails: the good answer stays', async (saved) => {
      const { now, end } = await twoReloads(saved, false);
      await end(0, ready(52));
      expect(now()).toEqual(['ready', 52]);
      await end(1, FAILED);
      expect(now()).toEqual(['ready', 52]);
    });

    it('the second fails before the first, which was asked after a write, works: the good answer replaces the error', async () => {
      const { now, end } = await twoReloads(true, false);
      await end(1, FAILED);
      expect(now()).toEqual(['error', undefined]);
      await end(0, ready(52));
      expect(now()).toEqual(['ready', 52]);
    });

    it('the first, after a write, fails while the second still runs: no error yet, the second decides', async () => {
      const { now, end } = await twoReloads(true, false);
      await end(0, FAILED);
      expect(now()).toEqual(['ready', 45]);
      await end(1, ready(52));
      expect(now()).toEqual(['ready', 52]);
    });

    it('tells its caller whether what it asked for is on screen, by itself or by a newer one', async () => {
      load.mockResolvedValueOnce(ready(45));
      const { result } = await renderHook(() => usePlanData(), { wrapper: wrapper('u1') });
      load.mockResolvedValueOnce(ready(46)).mockResolvedValueOnce(FAILED);
      await act(async () => expect(await result.current.reload()).toBe(true));
      await act(async () => expect(await result.current.reload()).toBe(false));
      let fail: (v: Loaded) => void = () => {};
      load.mockReturnValueOnce(new Promise((r) => (fail = r))).mockResolvedValueOnce(ready(52));
      await act(async () => {
        const older = result.current.reload();
        expect(await result.current.reload()).toBe(true);
        fail(FAILED);
        expect(await older).toBe(true);
      });
    });

    it.each([['before', [0, 1]], ['after', [1, 0]]] as const)('a load from before the write, answered %s the failed one after it, does not pass for new', async (_name, order) => {
      const { now, end } = await twoReloads(false, true);
      for (const i of order) await end(i, i === 0 ? ready(46) : FAILED);
      expect(now()).toEqual(['error', undefined]);
    });
  });

  describe('back in front (A32)', () => {
    const MIN = 60_000;
    let now = 0;
    let listeners: ((s: AppStateStatus) => void)[] = [];
    const go = (...states: AppStateStatus[]) => act(async () => states.forEach((s) => listeners.forEach((l) => l(s))));
    beforeEach(() => {
      now = 1_000_000;
      listeners = [];
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, l: (s: AppStateStatus) => void) => {
        listeners.push(l);
        return { remove: () => (listeners = listeners.filter((x) => x !== l)) };
      }) as never);
    });
    afterEach(() => jest.restoreAllMocks());

    it('after 5 minutes it reads again, with the old data on screen meanwhile', async () => {
      load.mockResolvedValueOnce({ ok: true, data: planData({ vdot: 45 }) });
      const { result } = await renderHook(() => usePlanData(), { wrapper: wrapper('u1') });
      await go('inactive', 'background');
      now += 5 * MIN;
      let finish: (v: Awaited<ReturnType<typeof loadPlanData>>) => void = () => {};
      load.mockReturnValueOnce(new Promise((r) => (finish = r)));
      await go('active');
      expect(load).toHaveBeenCalledTimes(2);
      expect(result.current).toMatchObject({ status: 'ready', data: { vdot: 45 } });
      await act(async () => finish({ ok: true, data: planData({ vdot: 52 }) }));
      expect(result.current.data?.vdot).toBe(52);
    });

    it('not sooner, not after Control Center, and not signed out', async () => {
      load.mockResolvedValue({ ok: true, data: EMPTY });
      const view = await render(<PlanDataProvider userId="u1">{null}</PlanDataProvider>);
      await go('background');
      now += 5 * MIN - 1;
      await go('active', 'inactive');
      now += 10 * MIN;
      await go('active');
      expect(load).toHaveBeenCalledTimes(1);
      await view.rerender(<PlanDataProvider userId={null}>{null}</PlanDataProvider>);
      await go('background');
      now += 10 * MIN;
      await go('active');
      expect(load).toHaveBeenCalledTimes(1);
    });
  });

  it('signed out, reads nothing', async () => {
    await renderHook(() => usePlanData(), { wrapper: wrapper(null) });
    expect(load).not.toHaveBeenCalled();
  });

  it('forgets the plan draft when the user signs out, so the next account never sees it', async () => {
    load.mockResolvedValue({ ok: true, data: EMPTY });
    const view = await render(<PlanDataProvider userId="u1">{null}</PlanDataProvider>);
    patchPlanDraft({ personal: { displayName: 'Lan', birthYear: null, sex: null, weightKg: 60, heightCm: null } });
    await view.rerender(<PlanDataProvider userId="u1">{null}</PlanDataProvider>);
    expect(getPlanDraft().personal).toBeDefined();
    await view.rerender(<PlanDataProvider userId={null}>{null}</PlanDataProvider>);
    expect(getPlanDraft()).toEqual({});
  });

  describe('when the account changes', () => {
    type Loaded = Awaited<ReturnType<typeof loadPlanData>>;
    const ready = (vdot: number): Loaded => ({ ok: true, data: { ...EMPTY, vdot } });
    let reload: () => Promise<boolean> = async () => false;
    function Probe() {
      const plan = usePlanData();
      reload = plan.reload;
      return <Text>{`${plan.status} ${plan.data?.vdot}`}</Text>;
    }
    const tree = (userId: string | null) => (
      <PlanDataProvider userId={userId}>
        <Probe />
      </PlanDataProvider>
    );

    it("never shows the previous account's data, signed out or while the next one loads", async () => {
      load.mockResolvedValueOnce(ready(45));
      const view = await render(tree('a'));
      expect(screen.getByText('ready 45')).toBeTruthy();
      await view.rerender(tree(null));
      expect(screen.getByText('loading undefined')).toBeTruthy();

      let finish: (v: Loaded) => void = () => {};
      load.mockReturnValueOnce(new Promise((r) => (finish = r)));
      await view.rerender(tree('b'));
      expect(screen.getByText('loading undefined')).toBeTruthy();
      await act(async () => finish(ready(60)));
      expect(screen.getByText('ready 60')).toBeTruthy();
    });

    it("drops a reload of the previous account that ends after the next one's data arrived", async () => {
      load.mockResolvedValueOnce(ready(45));
      const view = await render(tree('a'));
      let finish: (v: Loaded) => void = () => {};
      load.mockReturnValueOnce(new Promise((r) => (finish = r)));
      const late = reload();
      load.mockResolvedValueOnce(ready(60));
      await view.rerender(tree('b'));
      await act(async () => {
        finish(ready(46));
        await late;
      });
      expect(screen.getByText('ready 60')).toBeTruthy();
    });

    it("a failed first load of the next account is an error, not the previous one's data", async () => {
      load.mockResolvedValueOnce(ready(45));
      const view = await render(tree('a'));
      load.mockResolvedValueOnce({ ok: false, error: 'network' });
      await view.rerender(tree('b'));
      expect(screen.getByText('error undefined')).toBeTruthy();
    });

    it("a late reload asked by the previous account does not drop the next one's first load", async () => {
      load.mockResolvedValueOnce(ready(45));
      const view = await render(tree('a'));
      const reloadA = reload;
      let finish: (v: Loaded) => void = () => {};
      load.mockReturnValueOnce(new Promise((r) => (finish = r)));
      await view.rerender(tree('b'));
      load.mockResolvedValue(ready(46));
      await act(() => reloadA());
      await act(async () => finish(ready(60)));
      expect(screen.getByText('ready 60')).toBeTruthy();
    });

    it('loads again when the same account signs back in, never showing the old data as ready', async () => {
      load.mockResolvedValueOnce(ready(45));
      const view = await render(tree('a'));
      await view.rerender(tree(null));
      load.mockReturnValueOnce(new Promise(() => {}));
      await view.rerender(tree('a'));
      expect(screen.getByText('loading undefined')).toBeTruthy();
    });

    it('a load of the earlier sign-in that ends after the same account signed back in is dropped', async () => {
      let finish: (v: Loaded) => void = () => {};
      load.mockReturnValueOnce(new Promise((r) => (finish = r)));
      const view = await render(tree('a'));
      await view.rerender(tree(null));
      load.mockReturnValueOnce(new Promise(() => {}));
      await view.rerender(tree('a'));
      await act(async () => finish(ready(45)));
      expect(screen.getByText('loading undefined')).toBeTruthy();
    });

    describe('results whose save failed (A67)', () => {
      const tried = (durationS: number) => ({ result: { distanceM: 10000, durationS, date: '2026-12-21' }, badConditions: false });
      beforeEach(clearTried);

      it('a load that works forgets those from before it began: it shows what they stored', async () => {
        load.mockResolvedValue(ready(44));
        const { result } = await renderHook(usePlanData, { wrapper: wrapper('a') });
        addTried('a', tried(2400));
        load.mockResolvedValueOnce({ ok: false, error: 'network' });
        await act(() => result.current.reload());
        expect(getTried('a')).toEqual([tried(2400)]);
        let finish: (v: Awaited<ReturnType<typeof loadPlanData>>) => void = () => {};
        load.mockReturnValueOnce(new Promise((r) => (finish = r)));
        void result.current.reload();
        addTried('a', tried(2670));
        await act(async () => finish(ready(46)));
        expect(getTried('a')).toEqual([tried(2670)]);
        await act(() => result.current.reload());
        expect(getTried('a')).toBeUndefined();
      });

      it('are gone on sign-out, and never those of another account', async () => {
        load.mockResolvedValue(ready(44));
        const view = await render(tree('a'));
        addTried('a', tried(2400));
        expect(getTried('b')).toBeUndefined();
        await view.rerender(tree(null));
        expect(getTried('a')).toBeUndefined();
      });
    });

    it('a kept draft leaves the phone on sign-out (D8)', async () => {
      load.mockResolvedValue(ready(45));
      jest.mocked(storedSession).mockReturnValue({ user: { id: 'a' } } as never);
      const view = await render(tree('a'));
      patchPlanDraft({ goal: { goal: 'HM', raceDate: new Date(2027, 3, 21), goalTime: '1:45:00' } });
      expect(localStorage.getItem('planDraft')).toContain('1:45:00');
      jest.mocked(storedSession).mockReturnValue(null);
      await view.rerender(tree(null));
      expect(localStorage.getItem('planDraft')).toBeNull();
    });

    it('forgets the pending race result on sign-out, but keeps it through sign-in (D4c)', async () => {
      load.mockResolvedValue(ready(45));
      const result = { distanceM: 5000, durationS: 1157, date: '2026-12-01' };
      setPendingResult(result);
      const view = await render(tree(null));
      await view.rerender(tree('a'));
      expect(getPendingResult()).toEqual(result);
      await view.rerender(tree(null));
      expect(getPendingResult()).toBeNull();
    });
  });
});
