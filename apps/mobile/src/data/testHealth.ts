import type { IsoDate, RunLog, SyncedRun } from '@paceplan/core';

import type { HealthRun } from '../../modules/health-runs';
import type { Write } from './failure';

const CUT: Write = { ok: false, error: 'network' };

/**
 * An Apple Health and a database for tests. This Health lists no deletion in a read of everything (no anchor), which iOS
 * does not promise. `cut` ends the connection once, at that write: before the server applied it or after.
 */
export function fakeSync() {
  const changes: { run: HealthRun; deleted: boolean }[] = [];
  const rows = new Map<string, RunLog>();
  const state = { cut: null as null | { at: 'move' | 'add' | 'delete'; applied: boolean } };

  const write = (at: 'move' | 'add' | 'delete' | 'fill', apply: () => void) => async (): Promise<Write> => {
    const cut = state.cut?.at === at ? state.cut : null;
    if (cut) state.cut = null;
    if (!cut || cut.applied) apply();
    return cut ? CUT : { ok: true };
  };

  return {
    rows,
    state,
    save: (run: HealthRun) => void changes.push({ run, deleted: false }),
    remove: (run: HealthRun) => void changes.push({ run, deleted: true }),
    readRuns: async (sinceMs: number, anchor: string | null) => {
      const gone = new Set(changes.filter((c) => c.deleted).map((c) => c.run.uuid));
      const recent = changes.slice(Number(anchor ?? 0));
      return {
        runs: recent.filter((c) => !gone.has(c.run.uuid) && c.run.startMs >= sinceMs).map((c) => c.run),
        deleted: anchor === null ? [] : recent.filter((c) => c.deleted).map((c) => c.run.uuid.toLowerCase()),
        anchor: String(changes.length),
      };
    },
    loadRuns: async (from: IsoDate) => ({ ok: true as const, runs: [...rows.values()].filter((r) => r.date >= from) }),
    moveAnswers: (_: string, runs: RunLog[]) => write('move', () => runs.forEach((r) => rows.set(r.uuid, r)))(),
    addRuns: (_: string, runs: SyncedRun[]) =>
      write('add', () => runs.forEach((r) => rows.has(r.uuid) || rows.set(r.uuid, { ...r, sessionId: null, freeRun: false })))(),
    fillRuns: (_: string, runs: SyncedRun[]) => write('fill', () => runs.forEach((r) => rows.set(r.uuid, { ...(rows.get(r.uuid) as RunLog), ...r })))(),
    deleteRuns: (uuids: string[]) => write('delete', () => uuids.forEach((id) => rows.delete(id)))(),
  };
}

/** Every write request of a sync, cut before the server applied it and after. */
export const CUTS = (['move', 'add', 'delete'] as const).flatMap((at) => [false, true].map((applied) => ({ at, applied })));
