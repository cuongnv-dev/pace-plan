import type { RunLog } from '@paceplan/core';

import { useSession } from '@/auth/SessionProvider';
import { useHealthSync } from '@/data/HealthSyncProvider';
import { linkRuns } from '@/data/runsApi';
import { track } from '@/monitoring/analytics';

import { useSave } from './useSave';

/**
 * Stores the runner's answers: which session each of these runs belongs to, or none. `busy`: no answer is taken, also
 * during a sync, which may be deleting this run or moving its answer to the run that replaces it.
 */
export function useLinkRuns() {
  const { session } = useSession();
  const { syncing } = useHealthSync();
  const { save, saving, error } = useSave({ staysOpen: true });
  const link = async (runs: RunLog[]) => {
    if (!session || syncing) return;
    await save(async () => {
      const saved = await linkRuns(session.user.id, runs);
      if (saved.ok && runs.some((r) => r.sessionId !== null)) track('session_matched');
      return saved;
    });
  };
  return { link, busy: saving || syncing, error };
}
