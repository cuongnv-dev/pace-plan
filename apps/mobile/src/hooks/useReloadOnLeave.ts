import { useEffect, useRef } from 'react';

import { usePlanData } from '@/data/PlanDataProvider';

/**
 * The reload that a failed save leaves behind: a part of it may be stored. It runs when the screen closes, the back
 * gesture included; not before, or the data would shift under the form.
 */
export function useReloadOnLeave() {
  const { reload } = usePlanData();
  const owed = useRef<{ reload: typeof reload; partSaved: boolean } | null>(null);

  useEffect(
    () => () => {
      if (owed.current) void owed.current.reload(...(owed.current.partSaved ? [{ saved: true }] : []));
    },
    [],
  );

  return {
    /** `partSaved`: the server confirmed a part, in this try or an earlier one. */
    owe: (partSaved = false) => {
      owed.current = { reload, partSaved: partSaved || (owed.current?.partSaved ?? false) };
    },
    settle: () => {
      owed.current = null;
    },
  };
}
