import { createContext, use, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { REQUEST_TIMEOUT_MS } from '@/auth/supabase';

import { loadPlanData, type PlanData } from './planApi';
import { clearPlanDraft } from './planDraft';
import { clearTried, forgetTried, getTried } from './triedResults';

type PlanDataState = {
  status: 'loading' | 'ready' | 'error';
  data: PlanData | null;
  /**
   * `saved`: after a write that the server confirmed. If it fails then, the old data is known to be wrong and gives way to the error.
   * True: this load, or a newer one, worked and is shown.
   */
  reload: (after?: { saved: boolean }) => Promise<boolean>;
};

type Loaded = Omit<PlanDataState, 'reload'>;

const LOADING: Loaded = { status: 'loading', data: null };
const RELOAD_AFTER_MS = 5 * 60_000;

/** One load, over after REQUEST_TIMEOUT_MS in all: its requests come in two rounds and wait for the token before that. */
async function load(userId: string): ReturnType<typeof loadPlanData> {
  const tried = getTried(userId);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const gaveUp = new Promise<{ ok: false; error: 'network' }>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, error: 'network' }), REQUEST_TIMEOUT_MS);
  });
  try {
    const res = await Promise.race([loadPlanData(), gaveUp]);
    if (res.ok) forgetTried(userId, tried);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

const PlanDataContext = createContext<PlanDataState>({
  ...LOADING,
  reload: async () => false,
});

/** The current VDOT and active plan, loaded once per signed-in user and after 5 minutes away; screens call `reload` after a write. */
export function PlanDataProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  // Kept with its owner, so one account's data is never shown to another.
  const [loaded, setLoaded] = useState<{ userId: string | null; state: Loaded }>({ userId: null, state: LOADING });

  // Loads can end out of order, so each has a number. They write only for the account that is still signed in.
  const owner = useRef<string | null>(null);
  const newest = useRef(0);
  const shown = useRef(0); // the newest load that worked
  // Loads before this one started before the last confirmed write or sign-in: what they answer is old.
  const firstValid = useRef(0);

  const show = (user: string, mine: number, res: Awaited<ReturnType<typeof load>>) => {
    if (owner.current !== user) return;
    if (res.ok) {
      if (mine < shown.current || mine < firstValid.current) return;
      shown.current = mine;
      setLoaded({ userId: user, state: { status: 'ready', data: res.data } });
      return;
    }
    if (mine !== newest.current) return; // a newer load decides
    // Data of this account that is already on screen stays there, unless a write made it wrong.
    const keep = shown.current >= firstValid.current;
    setLoaded((prev) => (keep && prev.userId === user && prev.state.data ? prev : { userId: user, state: { status: 'error', data: null } }));
  };
  const reload = async (after?: { saved: boolean }) => {
    if (userId === null || owner.current !== userId) return false; // asked by a screen of the previous account
    setLoaded((prev) => (prev.state.status === 'error' ? { ...prev, state: LOADING } : prev)); // a retry must be seen; ready data stays on screen
    const mine = ++newest.current;
    if (after?.saved) firstValid.current = mine;
    show(userId, mine, await load(userId));
    return shown.current >= mine;
  };
  const showFirst = useEffectEvent(show);
  const reloadInFront = useEffectEvent(reload);

  // Another phone may have changed the account meanwhile.
  useEffect(() => {
    let leftAt: number | null = null;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') leftAt = Date.now();
      else if (next === 'active' && leftAt !== null) {
        const away = Date.now() - leftAt;
        leftAt = null;
        if (away >= RELOAD_AFTER_MS) void reloadInFront();
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!userId) return;
    owner.current = userId;
    const mine = ++newest.current;
    firstValid.current = mine;
    void load(userId).then((res) => showFirst(userId, mine, res));
    return () => {
      owner.current = null;
      // The next account must not see this one's typed name and weight, nor its race result.
      setLoaded({ userId: null, state: LOADING });
      clearPlanDraft();
      clearTried();
    };
  }, [userId]);

  const state = userId !== null && loaded.userId === userId ? loaded.state : LOADING;
  return <PlanDataContext value={{ ...state, reload }}>{children}</PlanDataContext>;
}

export const usePlanData = (): PlanDataState => use(PlanDataContext);
