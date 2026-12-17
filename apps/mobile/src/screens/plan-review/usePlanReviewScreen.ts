import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSession } from '@/auth/SessionProvider';
import { toIsoDate } from '@/components';
import { setPendingResult } from '@/data/pendingResult';
import { savePlan, saveProfile } from '@/data/planApi';
import { usePlanData } from '@/data/PlanDataProvider';
import { clearPlanDraft, getPlanDraft, patchPlanDraft } from '@/data/planDraft';

import { reviewView } from './planReview.logic';

/** Review step of create-plan: what the plan looks like, the disclaimer, and the save. */
export function usePlanReviewScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { session } = useSession();
  const { data, reload } = usePlanData();
  // Shown from the draft at mount: saving clears it while this screen is still up.
  const [{ input, checked }] = useState(getPlanDraft);
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false); // `saving` is one render late for a double tap

  useEffect(() => {
    if (!checked) router.replace('/create-plan');
  }, [checked, router]);

  const onCreate = async () => {
    if (busy.current) return;
    // The live draft: a retry must not see a first result that is already stored. Cleared: the account changed.
    const { personal, firstResult = null, savedResult, profileSaved, checked: live } = getPlanDraft();
    if (!session || !input || !checked || live !== checked) return router.replace('/create-plan');
    if (input.today !== toIsoDate(new Date())) return router.replace('/create-plan/generating');

    busy.current = true;
    setSaving(true);
    setError(null);
    const fail = (code: 'network' | 'failed') => {
      busy.current = false;
      setSaving(false);
      setError(t(code === 'network' ? 'errors.saveNetwork' : 'errors.saveFailed'));
    };
    const userId = session.user.id;
    if (personal && (data?.profile || profileSaved || Object.values(personal).some((v) => v !== null))) {
      const profile = await saveProfile(userId, personal);
      if (getPlanDraft().checked !== checked) return; // signed out meanwhile: the draft and the route are not ours now
      if (!profile.ok) return fail(profile.error);
      patchPlanDraft({ profileSaved: true });
    }
    const firstResultId = JSON.stringify(savedResult?.result) === JSON.stringify(firstResult) ? savedResult?.id : undefined;
    const saved = await savePlan({ userId, input, plan: checked.plan, firstResult, firstResultId });
    if (getPlanDraft().checked !== checked) return;
    if (!saved.ok) {
      if (saved.firstResultSaved) {
        patchPlanDraft({ firstResult: null });
      } else if (firstResult && saved.firstResultId !== undefined) {
        patchPlanDraft({ savedResult: { id: saved.firstResultId, result: firstResult } });
      }
      // Part of it is stored: Profile and Pace must not keep the old data.
      if (saved.firstResultSaved || getPlanDraft().profileSaved) await reload();
      return fail(saved.error);
    }
    setPendingResult(null);
    clearPlanDraft();
    await reload();
    if (router.canDismiss()) router.dismissAll(); // swiping back from Today must not reopen the form
    router.replace('/today');
  };

  return {
    view: checked ? reviewView(checked, t) : null,
    accepted,
    onToggleAccepted: () => setAccepted((v) => !v),
    saving,
    error,
    onCreate,
    onEdit: () => router.dismissTo('/create-plan'),
    onHealth: () => router.navigate('/page/health'),
  };
}
