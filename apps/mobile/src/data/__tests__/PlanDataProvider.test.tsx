import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { loadPlanData } from '../planApi';
import { PlanDataProvider, usePlanData } from '../PlanDataProvider';

jest.mock('../planApi', () => ({ loadPlanData: jest.fn() }));
const load = jest.mocked(loadPlanData);
const EMPTY = { vdot: null, active: null, profile: null };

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
    load.mockResolvedValueOnce({ ok: true, data: EMPTY }).mockResolvedValueOnce({ ok: true, data: { vdot: 52, active: null, profile: null } });
    const { result } = await renderHook(() => usePlanData(), {
      wrapper: wrapper('u1'),
    });
    await act(() => result.current.reload());
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current.data).toEqual({ vdot: 52, active: null, profile: null });
  });

  it('a failed load is an error', async () => {
    load.mockResolvedValue({ ok: false, error: 'network' });
    const { result } = await renderHook(() => usePlanData(), {
      wrapper: wrapper('u1'),
    });
    expect(result.current.status).toBe('error');
  });

  it('signed out, reads nothing', async () => {
    await renderHook(() => usePlanData(), { wrapper: wrapper(null) });
    expect(load).not.toHaveBeenCalled();
  });
});
