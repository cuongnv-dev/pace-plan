import { planDays } from '@paceplan/core';
import { createContext, use, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { track } from '@/monitoring/analytics';
import { reportFailure } from '@/monitoring/errors';

import type { DataError } from './failure';
import { deviceId, isAvailable, requestAccess } from './health';
import { getConnection, setConnection, type HealthConnection } from './healthConnection';
import { syncHealth, type SyncResult } from './healthSync';
import { usePlanData } from './PlanDataProvider';

type HealthSync = {
  available: boolean;
  connection: 'none' | 'later' | 'on';
  syncing: boolean;
  error: DataError | null;
  syncedAt: string | null;
  /** The last sync read everything and found no run: access may be off. */
  empty: boolean;
  connect: () => Promise<void>;
  later: () => void;
  stop: () => void;
  /** Reads everything again from the plan's first day. */
  syncNow: () => Promise<void>;
};

const HealthSyncContext = createContext<HealthSync>({
  available: false,
  connection: 'none',
  syncing: false,
  error: null,
  syncedAt: null,
  empty: false,
  connect: async () => {},
  later: () => {},
  stop: () => {},
  syncNow: async () => {},
});

type State = { userId: string | null; stored: HealthConnection | null; syncing: boolean; error: DataError | null };
const initial = (userId: string | null): State => ({ userId, stored: userId === null ? null : getConnection(userId), syncing: false, error: null });

/** When to sync (D9): a connected account's plan is ready, the app returns to the front, or the runner asks. */
export function HealthSyncProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const { data, reload } = usePlanData();
  const active = data?.active ?? null;
  const planId = active?.id ?? null;
  // Kept with its owner, so one account's connection is never shown to another.
  const [state, setState] = useState(() => initial(userId));
  if (state.userId !== userId) setState(initial(userId));
  const patch = (p: Partial<State>) => setState((prev) => (prev.userId === userId ? { ...prev, ...p } : prev));
  const on = state.stored !== null && state.stored !== 'later' ? state.stored : null;
  const connected = on !== null;

  const running = useRef<Promise<SyncResult> | null>(null);
  // Stored runs may not be on screen: a sync failed without hearing back, or its reload failed. The next good sync finds
  // nothing new.
  const needsReload = useRef(false);
  // Asked for while a sync ran, by the runner or by a return to the front: it follows when that one ends.
  const again = useRef(false);
  // The next sync reads everything: the runner asked for it, and no sync has done it yet.
  const fullNext = useRef(false);

  // What follows a sync is for the plan of now, not the one that sync began with.
  const plan = useRef(active);
  useEffect(() => {
    plan.current = active;
  }, [active]);

  const run = async (full: boolean) => {
    if (userId === null || !plan.current || !connected) return;
    if (full) fullNext.current = true;
    if (running.current) {
      if (full) again.current = true;
      await running.current;
      return;
    }
    const everything = fullNext.current;
    fullNext.current = false;
    const job = syncHealth(userId, { id: plan.current.id, ...planDays(plan.current.plan) }, everything).catch((): SyncResult => {
      reportFailure('health', { code: 'ERR_SYNC' }); // the phone's storage can throw
      return { ok: false, error: 'failed' };
    });
    running.current = job;
    patch({ syncing: true, error: null });
    const res = await job;
    if (running.current !== job) return; // the account changed
    running.current = null;
    if (everything && !res.ok) fullNext.current = true;
    const stored = getConnection(userId);
    const error = res.ok || res.error === 'locked' ? null : res.error;
    // Stopped meanwhile: an error of that sync says nothing to the runner.
    patch({ stored, error: stored === null ? null : error });
    if (error) needsReload.current = true;
    if (res.ok && res.changed) track('health_synced');
    if (res.ok && (res.changed || needsReload.current)) {
      needsReload.current = false; // before the wait: a newer sync may fail during it
      if (!(await reload())) needsReload.current = true;
    }
    if (again.current && !running.current) {
      again.current = false;
      await run(false);
    }
    if (!running.current) patch({ syncing: false }); // else a newer sync is at work
  };
  const sync = useEffectEvent(() => run(false));

  // A sync of the previous account ends unseen.
  useEffect(
    () => () => {
      running.current = null;
      needsReload.current = false;
      again.current = false;
      fullNext.current = false;
    },
    [userId],
  );

  useEffect(() => {
    if (!connected || planId === null) return;
    let live = true;
    void (async () => {
      await running.current; // a sync of the previous plan or connection does not count for this one
      if (live) await sync();
    })();
    return () => {
      live = false;
    };
  }, [userId, connected, planId]);

  useEffect(() => {
    // Control Center and the access sheet only make the app inactive: a return comes from the background.
    let wasInBackground = false;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') wasInBackground = true;
      else if (next === 'active' && wasInBackground) {
        wasInBackground = false;
        again.current = running.current !== null; // that sync may have been cut, or have read too early
        void sync();
      }
    });
    return () => sub.remove();
  }, []);

  const store = (stored: HealthConnection | null) => {
    if (userId === null) return;
    setConnection(userId, stored);
    patch({ stored, error: null });
  };

  // The effect above starts the first sync, now or once a plan exists.
  const connect = async () => {
    if (userId === null) return;
    try {
      if (deviceId() === null) throw new Error('no device id'); // the connection could not be stored
      await requestAccess();
    } catch {
      reportFailure('health', { code: 'ERR_HEALTH' });
      patch({ error: 'failed' });
      return;
    }
    const before = getConnection(userId);
    // A double tap must not forget what the first sync stored.
    if (before === null || before === 'later') store({ planId: null, anchor: null, syncedAt: null });
    else patch({ stored: before, error: null }); // not seen before if iOS had no device id when the app opened
  };

  const value: HealthSync = {
    available: isAvailable(),
    connection: on ? 'on' : state.stored === 'later' ? 'later' : 'none',
    syncing: connected && state.syncing,
    error: state.error,
    syncedAt: on?.syncedAt ?? null,
    empty: on?.empty ?? false,
    connect,
    later: () => store('later'),
    stop: () => store(null),
    syncNow: () => run(true),
  };
  return <HealthSyncContext value={value}>{children}</HealthSyncContext>;
}

export const useHealthSync = (): HealthSync => use(HealthSyncContext);
