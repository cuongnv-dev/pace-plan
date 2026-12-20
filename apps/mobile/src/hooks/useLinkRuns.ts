import type { RunLog } from '@paceplan/core';
import { useState } from 'react';

import { useSession } from '@/auth/SessionProvider';
import { useHealthSync } from '@/data/HealthSyncProvider';
import { linkRuns } from '@/data/runsApi';
import { track } from '@/monitoring/analytics';

import { useSave } from './useSave';

/**
 * Stores the runner's answers: which session each of these runs belongs to, or none. `asked` is the run the screen asks
 * about, if it can change: an error goes away with its run. `busy`: no answer is taken, also during a sync, since an
 * answer writes the whole run and would bring back one that the sync has just deleted.
 */
export function useLinkRuns(asked?: string) {
  const { session } = useSession();
  const { syncing } = useHealthSync();
  const { save, saving, error, clearError } = useSave({ staysOpen: true });
  const [answered, setAnswered] = useState(asked);
  if (error && answered !== asked) clearError();
  const link = async (runs: RunLog[]) => {
    if (!session || syncing) return;
    setAnswered(asked);
    await save(async () => {
      const saved = await linkRuns(session.user.id, runs);
      if (saved.ok && runs.some((r) => r.sessionId !== null)) track('session_matched');
      return saved;
    });
  };
  return { link, busy: saving || syncing, saving, error };
}
