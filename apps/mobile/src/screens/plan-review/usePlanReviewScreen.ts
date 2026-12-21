import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSession } from '@/auth/SessionProvider';
import { PAGES } from '@/content/pages';
import { setPendingResult } from '@/data/pendingResult';
import { savePlan, saveProfile } from '@/data/planApi';
import { usePlanData } from '@/data/PlanDataProvider';
import { clearPlanDraft, getPlanDraft, patchPlanDraft } from '@/data/planDraft';
import { NO_PROFILE, notKnown, profileChanges } from '@/data/profile.logic';
import { useReloadOnLeave } from '@/hooks/useReloadOnLeave';
import { toIsoDate } from '@/i18n/isoDate';
import { track } from '@/monitoring/analytics';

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
  const reloadOnLeave = useReloadOnLeave();
  const busy = useRef(false); // `saving` is one render late for a double tap

  useEffect(() => {
    if (!checked) router.replace('/create-plan');
  }, [checked, router]);

  const onCreate = async () => {
    if (busy.current) return;
    // The live draft: a retry must not see a first result that is already stored. Cleared: the account changed.
    const { personal, profileKnown = data?.profile ?? NO_PROFILE, firstResult = null, tried, planTried, checked: live } = getPlanDraft();
    if (!session || !input || !checked || live !== checked) return router.replace('/create-plan');
    if (input.today !== toIsoDate(new Date())) return router.replace('/create-plan/generating');

    busy.current = true;
    setSaving(true);
    setError(null);
    const fail = (code: 'network' | 'failed') => {
      busy.current = false;
      setSaving(false);
      reloadOnLeave.owe(); // the part without an answer may be stored
      setError(t(code === 'network' ? 'errors.saveNetwork' : 'errors.saveFailed'));
    };
    const userId = session.user.id;
    const changes = personal ? profileChanges(personal, profileKnown) : {};
    const hasChanges = Object.keys(changes).length > 0;
    if (hasChanges) {
      patchPlanDraft({ profileKnown: notKnown(profileKnown, changes) });
      const profile = await saveProfile(userId, changes);
      if (getPlanDraft().checked !== checked) return; // signed out meanwhile: the draft and the route are not ours now
      if (!profile.ok) {
        // Without a network answer it may be stored all the same: Profile must not keep the old data.
        if (profile.error === 'network') await reload();
        return fail(profile.error);
      }
      patchPlanDraft({ profileKnown: { ...profileKnown, ...changes } });
    }
    const saved = await savePlan({ userId, input, plan: checked.plan, firstResult, tried, planTried });
    if (getPlanDraft().checked !== checked) return;
    if (!saved.ok) {
      if (saved.firstResultSaved) patchPlanDraft({ firstResult: null });
      else if (firstResult) patchPlanDraft({ tried: [...(tried ?? []), firstResult] });
      if (saved.error === 'network' && (saved.firstResultSaved || !firstResult)) patchPlanDraft({ planTried: true });
      // Part of it is stored: Profile and Pace must not keep the old data.
      if (saved.firstResultSaved || hasChanges) await reload({ saved: true });
      return fail(saved.error);
    }
    reloadOnLeave.settle();
    track('plan_created'); // before the reload, which can fail on its own
    setPendingResult(null);
    clearPlanDraft();
    await reload({ saved: true });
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
    health: { label: PAGES.health.title, onPress: () => router.navigate('/page/health') },
  };
}
