import type { RunLog } from '@paceplan/core';

import { useSession } from '@/auth/SessionProvider';
import { linkRuns } from '@/data/runsApi';
import { track } from '@/monitoring/analytics';

import { useSave } from './useSave';

/** Stores the runner's answers: which session each of these runs belongs to, or none. */
export function useLinkRuns() {
  const { session } = useSession();
  const { save, saving, error } = useSave({ staysOpen: true });
  const link = async (runs: RunLog[]) => {
    if (!session) return;
    await save(async () => {
      const saved = await linkRuns(session.user.id, runs);
      if (saved.ok && runs.some((r) => r.sessionId !== null)) track('session_matched');
      return saved;
    });
  };
  return { link, saving, error };
}
