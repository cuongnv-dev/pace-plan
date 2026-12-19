import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { useSession } from '@/auth/SessionProvider';
import { personalValues, readPersonal, usePersonalForm, type PersonalValues } from '@/components';
import { saveProfile, type Profile } from '@/data/planApi';
import { usePlanData } from '@/data/PlanDataProvider';
import { clearPlanDraft } from '@/data/planDraft';
import { useFormState } from '@/hooks/useFormState';
import { useSave } from '@/hooks/useSave';
import { toIsoDate } from '@/i18n/isoDate';

/** Personal data: the five optional fields, saved together. */
export function usePersonalInfoScreen() {
  const router = useRouter();
  const { session } = useSession();
  const { status, data } = usePlanData();
  // Opened from a link before the data is there, the form would start empty, and saving it would wipe the saved fields.
  const [hasData] = useState(status === 'ready');
  const { save, saving, error, clearError } = useSave();
  const saved = data?.profile ?? null;
  const state = useFormState<PersonalValues>(() => personalValues(saved), clearError);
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

  const onSave = async () => {
    const latest = read(state.getValues()); // not this render's values
    if (!session || !latest.canSave) return;
    if (!(await save(() => saveProfile(session.user.id, latest.personal)))) return;
    clearPlanDraft(); // it keeps its own typed copy of these fields
    router.back();
  };

  return { hasData, form, canSave: canSave && !saving, saving, error, onSave };
}
