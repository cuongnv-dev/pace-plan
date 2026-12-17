import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';

import type { Write } from '@/data/failure';
import { usePlanData } from '@/data/PlanDataProvider';

/** Saving from a form screen: one write at a time, its error text, and the reload of the data afterwards. */
export function useSave() {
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

  /** true: saved, reloaded, and the screen is still open. After that it stays busy, as the screen closes. */
  const save = async (write: () => Promise<Write>): Promise<boolean> => {
    if (busy.current) return false;
    Keyboard.dismiss(); // nothing more is typed into what is being saved
    busy.current = true;
    setSaving(true);
    setError(null);
    const res = await write();
    if (!mounted.current) return false; // signed out meanwhile: the data and the route are not ours now
    reloadOnLeave.current = res.ok ? null : reload;
    if (res.ok) {
      await reload();
      return mounted.current;
    }
    busy.current = false;
    setSaving(false);
    setError(t(res.error === 'network' ? 'errors.saveNetwork' : 'errors.saveFailed'));
    return false;
  };

  return { save, saving, error, clearError: () => setError(null) };
}
