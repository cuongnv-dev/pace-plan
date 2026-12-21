import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';

import type { Write } from '@/data/failure';
import { usePlanData } from '@/data/PlanDataProvider';

/**
 * Saving from a screen: one write at a time, its error text, and the reload of the data afterwards. A form closes once
 * saved, so it stays busy; a screen that `staysOpen` takes the next write as soon as the data is loaded again.
 */
export function useSave({ staysOpen = false } = {}) {
  const { t } = useTranslation();
  const { reload } = usePlanData();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false); // `saving` is one render late for a double tap
  const mounted = useRef(true);
  // Set by a failed save, which may have written a part. Not reloaded before leaving: the data would shift under the form.
  const reloadOnLeave = useRef<typeof reload | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void reloadOnLeave.current?.(); // here, so the back gesture counts too
    };
  }, []);

  /** true: saved, reloaded, and the screen is still open. */
  const save = async (write: () => Promise<Write>): Promise<boolean> => {
    if (busy.current) return false;
    Keyboard.dismiss(); // nothing more is typed into what is being saved
    busy.current = true;
    setSaving(true);
    setError(null);
    const res = await write();
    if (!mounted.current) {
      // Closed or signed out meanwhile, so the route is not ours. The screen below still needs what was written; after a
      // sign-out this reload does nothing.
      if (staysOpen) void reload();
      return false;
    }
    // The server answered, so loading works: the next tap starts from what is stored. Without a network it would only
    // keep the runner waiting.
    const reloadNow = res.ok || (staysOpen && res.error === 'failed');
    reloadOnLeave.current = reloadNow ? null : reload;
    // A linked run is a detail: when its reload fails, the plan stays on screen.
    if (reloadNow) await reload({ saved: res.ok && !staysOpen });
    if (res.ok && !staysOpen) return mounted.current;
    busy.current = false;
    setSaving(false);
    if (res.ok) return mounted.current;
    setError(t(res.error === 'network' ? 'errors.saveNetwork' : 'errors.saveFailed'));
    return false;
  };

  return { save, saving, error, clearError: () => setError(null) };
}
