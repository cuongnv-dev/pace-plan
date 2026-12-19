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
  // A sync that failed may have stored runs without hearing back; the next good one finds nothing new.
  const needsReload = useRef(false);
  // The runner asked for everything while a sync ran: that sync does it when it ends.
  const fullNext = useRef(false);

  const run = async (full: boolean) => {
    if (userId === null || !active || !connected) return;
    if (running.current) {
      if (full) fullNext.current = true;
      await running.current;
      return;
    }
    const job = syncHealth(userId, { id: active.id, ...planDays(active.plan) }, full).catch((): SyncResult => {
      reportFailure('health', { code: 'ERR_SYNC' }); // the phone's storage can throw
      return { ok: false, error: 'failed' };
    });
    running.current = job;
    patch({ syncing: true, error: null });
    const res = await job;
    if (running.current !== job) return; // the account changed
    running.current = null;
    const stored = getConnection(userId);
    const error = res.ok || res.error === 'locked' ? null : res.error;
    // Stopped meanwhile: an error of that sync says nothing to the runner.
    patch({ stored, error: stored === null ? null : error });
    if (error) needsReload.current = true;
    if (res.ok && res.changed) track('health_synced');
    if (res.ok && (res.changed || needsReload.current)) {
      needsReload.current = false; // before the wait: a newer sync may fail during it
      await reload();
    }
    if (fullNext.current && !running.current) {
      fullNext.current = false;
      await run(true);
    }
    if (!running.current) patch({ syncing: false }); // else a newer sync is at work
  };
  const sync = useEffectEvent(() => run(false));

  // A sync of the previous account ends unseen.
  useEffect(
    () => () => {
      running.current = null;
      needsReload.current = false;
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
    connect,
    later: () => store('later'),
    stop: () => store(null),
    syncNow: () => run(true),
  };
  return <HealthSyncContext value={value}>{children}</HealthSyncContext>;
}

export const useHealthSync = (): HealthSync => use(HealthSyncContext);
