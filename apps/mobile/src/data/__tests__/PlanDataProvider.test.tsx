import { act, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text } from 'react-native';

import { getPendingResult, setPendingResult } from '../pendingResult';
import { getPlanDraft, patchPlanDraft } from '../planDraft';
import { loadPlanData } from '../planApi';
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
    let reload: () => Promise<void> = async () => {};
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
