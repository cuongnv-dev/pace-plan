import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';

import { setPendingResult } from './pendingResult';
import { loadPlanData, type PlanData } from './planApi';
import { clearPlanDraft } from './planDraft';

type PlanDataState = {
  status: 'loading' | 'ready' | 'error';
  data: PlanData | null;
  reload: () => Promise<void>;
};

type Loaded = Omit<PlanDataState, 'reload'>;

const LOADING: Loaded = { status: 'loading', data: null };
const toState = (res: Awaited<ReturnType<typeof loadPlanData>>): Loaded =>
  res.ok ? { status: 'ready', data: res.data } : { status: 'error', data: null };

const PlanDataContext = createContext<PlanDataState>({
  ...LOADING,
  reload: async () => {},
});

/** The current VDOT and active plan, loaded once per signed-in user; screens call `reload` after a write. */
export function PlanDataProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  // Kept with its owner, so one account's data is never shown to another.
  const [loaded, setLoaded] = useState<{ userId: string | null; state: Loaded }>({ userId: null, state: LOADING });

  // Loads can end out of order: only the newest one writes, and only for the account that is still signed in.
  const owner = useRef<string | null>(null);
  const newest = useRef(0);

  const reload = async () => {
    if (userId === null || owner.current !== userId) return; // asked by a screen of the previous account
    const load = ++newest.current;
    setLoaded((prev) => (prev.state.status === 'error' ? { ...prev, state: LOADING } : prev)); // a retry must be seen; ready data stays on screen
    const state = toState(await loadPlanData());
    if (owner.current === userId && load === newest.current) setLoaded({ userId, state });
  };

  useEffect(() => {
    if (!userId) return;
    owner.current = userId;
    const load = ++newest.current;
    void loadPlanData().then((res) => owner.current === userId && load === newest.current && setLoaded({ userId, state: toState(res) }));
    return () => {
      owner.current = null;
      // The next account must not see this one's typed name and weight, nor its race result.
      setLoaded({ userId: null, state: LOADING });
      clearPlanDraft();
      setPendingResult(null);
    };
  }, [userId]);

  const state = userId !== null && loaded.userId === userId ? loaded.state : LOADING;
  return <PlanDataContext value={{ ...state, reload }}>{children}</PlanDataContext>;
}

export const usePlanData = (): PlanDataState => use(PlanDataContext);
