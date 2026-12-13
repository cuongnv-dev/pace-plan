import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { loadPlanData, type PlanData } from './planApi';

type PlanDataState = {
  status: 'loading' | 'ready' | 'error';
  data: PlanData | null;
  reload: () => Promise<void>;
};

const toState = (res: Awaited<ReturnType<typeof loadPlanData>>): Omit<PlanDataState, 'reload'> =>
  res.ok ? { status: 'ready', data: res.data } : { status: 'error', data: null };

const PlanDataContext = createContext<PlanDataState>({
  status: 'loading',
  data: null,
  reload: async () => {},
});

/** The current VDOT and active plan, loaded once per signed-in user; screens call `reload` after a write. */
export function PlanDataProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const [state, setState] = useState<Omit<PlanDataState, 'reload'>>({
    status: 'loading',
    data: null,
  });

  const reload = async () => {
    setState(toState(await loadPlanData()));
  };

  useEffect(() => {
    if (!userId) return;
    let live = true; // a sign-out mid-load must not write the old user's data
    void loadPlanData().then((res) => live && setState(toState(res)));
    return () => {
      live = false;
    };
  }, [userId]);

  return <PlanDataContext value={{ ...state, reload }}>{children}</PlanDataContext>;
}

export const usePlanData = (): PlanDataState => use(PlanDataContext);
