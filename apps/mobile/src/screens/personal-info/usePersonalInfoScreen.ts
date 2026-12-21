import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { useSession } from '@/auth/SessionProvider';
import { personalValues, readPersonal, usePersonalForm, type PersonalValues } from '@/components';
import { saveProfile } from '@/data/planApi';
import { usePlanData } from '@/data/PlanDataProvider';
import { dropDraftPersonal } from '@/data/planDraft';
import { NO_PROFILE, notKnown, profileChanges, type KnownProfile } from '@/data/profile.logic';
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
  // From when the form was opened: a later load may bring fields that another phone changed, which are not this form's to undo.
  const [known, setKnown] = useState<KnownProfile>(() => data?.profile ?? NO_PROFILE);
  const state = useFormState<PersonalValues>(() => personalValues(data?.profile ?? null), clearError);
  const read = (values: PersonalValues) => {
    const { personal, errors } = readPersonal(values, toIsoDate(new Date()));
    const changes = profileChanges(personal, known);
    return { changes, errors, canSave: Object.keys(changes).length > 0 && !Object.keys(errors).length };
  };
  const { errors, canSave } = read(state.values);
  const form = usePersonalForm(state, errors);

  useEffect(() => {
    if (!hasData) router.dismissTo('/profile'); // navigate would stack a second set of tabs
  }, [hasData, router]);

  const onSave = async () => {
    const latest = read(state.getValues()); // not this render's values
    if (!session || !latest.canSave) return;
    const { changes } = latest;
    dropDraftPersonal(); // before the answer, which may be lost: a plan begun before must not bring the old values back
    setKnown(notKnown(known, changes));
    if (await save(() => saveProfile(session.user.id, changes))) router.back();
  };

  return { hasData, form, canSave: canSave && !saving, saving, error, onSave };
}
