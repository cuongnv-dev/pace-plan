import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';

import { useSession } from '@/auth/SessionProvider';
import { personalValues, readPersonal, toIsoDate, usePersonalForm, type PersonalValues } from '@/components';
import { saveProfile, type Profile } from '@/data/planApi';
import { usePlanData } from '@/data/PlanDataProvider';
import { clearPlanDraft } from '@/data/planDraft';
import { useFormState } from '@/hooks/useFormState';

/** Personal data: the five optional fields, saved together. */
export function usePersonalInfoScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { session } = useSession();
  const { status, data, reload } = usePlanData();
  // Opened from a link before the data is there, the form would start empty, and saving it would wipe the saved fields.
  const [hasData] = useState(status === 'ready');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false); // `saving` is one render late for a double tap
  const mounted = useRef(true);
  const reloadOnLeave = useRef<typeof reload | null>(null); // set by a failed save: its write may have reached the server
  const saved = data?.profile ?? null;
  const state = useFormState<PersonalValues>(() => personalValues(saved), () => setError(null));
  const read = (values: PersonalValues) => {
    const { personal, errors } = readPersonal(values, toIsoDate(new Date()));
    const changed = (Object.keys(personal) as (keyof Profile)[]).some((key) => personal[key] !== (saved?.[key] ?? null));
    return { personal, errors, canSave: changed && !Object.keys(errors).length };
  };
  const { errors, canSave } = read(state.values);
  const form = usePersonalForm(state, errors);

  useEffect(() => {
    if (!hasData) router.dismissTo('/profile'); // navigate would stack a second set of tabs
  }, [hasData, router]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void reloadOnLeave.current?.(); // here, so the back gesture counts too
    };
  }, []);

  const onSave = async () => {
    const latest = read(state.getValues()); // not this render's values
    if (busy.current || !session || !latest.canSave) return;
    Keyboard.dismiss();
    busy.current = true;
    setSaving(true);
    setError(null);
    const res = await saveProfile(session.user.id, latest.personal);
    if (!mounted.current) return; // signed out meanwhile: the draft and the route are not ours now
    reloadOnLeave.current = res.ok ? null : reload;
    if (res.ok) {
      clearPlanDraft(); // it keeps its own typed copy of these fields
      await reload();
      if (mounted.current) router.back();
      return;
    }
    busy.current = false;
    setSaving(false);
    setError(t(res.error === 'network' ? 'errors.saveNetwork' : 'errors.saveFailed'));
  };

  return { hasData, form, canSave: canSave && !saving, saving, error, onSave };
}
