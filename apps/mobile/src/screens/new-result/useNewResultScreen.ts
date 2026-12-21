import { daysBetween, pacesForVdot, PLAN_WEEKS, shownVdot, vdotUpdate, type RaceResult, type ResultWarning, type VdotUpdate } from '@paceplan/core';
import { useCanGoBack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Keyboard, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUnistyles } from 'react-native-unistyles';

import { useSession } from '@/auth/SessionProvider';
import { resultValues, useResultForm } from '@/components';
import type { Write } from '@/data/failure';
import { setPendingResult } from '@/data/pendingResult';
import { usePlanData } from '@/data/PlanDataProvider';
import { addTried, clearTried, getTried } from '@/data/triedResults';
import { correctVdot, removeVdot, saveVdot, type EnteredResult } from '@/data/vdotApi';
import { useSave } from '@/hooks/useSave';
import { fromIsoDate, toIsoDate } from '@/i18n/isoDate';
import { spokenText } from '@/i18n/spoken.logic';
import { track } from '@/monitoring/analytics';

import { initialValues, proposalView } from './newResult.logic';

type Proposal = {
  result: RaceResult;
  badConditions: boolean;
  shown: Parameters<typeof proposalView>[1];
  update: VdotUpdate;
  /** Results that may be stored, unseen by the VDOT this one starts from. */
  tried?: EnteredResult[];
  /** The result's age (spec 7.2), unless the `old` outcome says it. */
  warning?: ResultWarning;
};

/** New result, or with `edit=1` the newest one corrected: what it does to the VDOT (spec 7.5), and the write once the runner confirms it. */
export function useNewResultScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useUnistyles(); // scrollTo takes a number, not a style
  const params = useLocalSearchParams<{ distance?: string; date?: string; edit?: string }>();
  const editing = params.edit === '1';
  const { session } = useSession();
  const { status, data, reload } = usePlanData();
  const alone = !useCanGoBack();
  // Kept from the start: the reload after a save changes the newest entry while this screen is still open.
  // A link opened before the data is there has nothing to fill in, and goes to the Pace tab.
  const [wrong] = useState(() => (editing && data?.vdotHistory[0]?.result ? data.vdotHistory[0] : null));
  const [badConditions, setBadConditions] = useState(wrong?.result?.badConditions ?? false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const { save, saving, error, clearError } = useSave();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const onEdit = () => {
    setProposal(null);
    clearError();
  };
  const { form, valid, submit } = useResultForm({
    onEdit,
    initial: wrong?.result ? resultValues(wrong.result) : initialValues(params),
    // A correction keeps the day the VDOT applied, so a later race cannot be behind it.
    maxDate: wrong ? fromIsoDate(wrong.appliedOn) : undefined,
  });
  // By its place, not the second one: a reload may bring a newer entry from another phone while the form is open.
  const before = data?.vdotHistory[wrong ? data.vdotHistory.findIndex((e) => e.id === wrong.id) + 1 : 0];
  const nothingToUpdate = status === 'ready' && (editing ? !wrong : !before);

  useEffect(() => {
    if (nothingToUpdate) router.dismissTo('/pace'); // navigate would stack a second set of tabs
  }, [nothingToUpdate, router]);

  const onCalculate = () => {
    Keyboard.dismiss(); // show the proposal, not the keyboard
    const read = submit();
    const replaced = wrong ?? before;
    if (!session || !read || !replaced) return;
    const { result } = read;
    const own = shownVdot(result.distanceM, result.durationS);
    const update = vdotUpdate({
      result: { vdot: own, date: result.date },
      badConditions,
      before: before ? { vdot: before.vdot, appliedOn: before.appliedOn, resultDate: before.result?.date ?? null } : null,
      on: wrong?.appliedOn ?? toIsoDate(new Date()),
    });
    const active = data?.active;
    const today = toIsoDate(new Date());
    const plan =
      wrong && active && active.plan.raceDate > today
        ? { vdot: active.input.vdot, canRemake: daysBetween(today, active.plan.raceDate) >= PLAN_WEEKS.minDaysOut }
        : undefined;
    const shown = { from: replaced.vdot, result: own, back: wrong ? before?.vdot : undefined, plan };
    const old = update.kind === 'keep' && update.reason === 'old';
    const warning = read.warnings.find((w) => !(old && w === 'resultStale'));
    setProposal({ result, badConditions, shown, update, tried: getTried(session.user.id), warning });
    clearError(); // of a save the form was edited during
    // Tell VoiceOver what happened.
    const { title, notes } = proposalView(update, shown, t);
    AccessibilityInfo.announceForAccessibility(spokenText([`${title}.`, ...notes, ...(warning ? [t(`warnings.${warning}`)] : [])].join(' '), t));
  };

  const onUpdate = async () => {
    if (!session || !proposal) return;
    const { result, update } = proposal;
    const write = async (): Promise<Write> => {
      if (update.kind === 'keep') return wrong ? removeVdot(wrong) : { ok: true }; // a new result that changes nothing has no button
      const entered = { result, badConditions: proposal.badConditions };
      if (wrong) return correctVdot(wrong, { ...entered, vdot: update.vdot });
      const saved = await saveVdot({ userId: session.user.id, ...entered, vdot: update.vdot, tried: proposal.tried });
      if (!saved.ok) addTried(session.user.id, entered);
      else {
        clearTried();
        track('vdot_updated'); // counts new results only: a correction is not one
      }
      return saved;
    };
    if (!(await save(write))) return;
    setPendingResult(null); // a result from the calculator is no longer the last one entered
    router.dismissTo('/pace');
  };

  const view = proposal && proposalView(proposal.update, proposal.shown, t);
  return {
    status: status === 'ready' ? null : status,
    onRetry: reload,
    nothingToUpdate,
    editing,
    form,
    badConditions,
    onToggleBadConditions: () => {
      setBadConditions((v) => !v);
      onEdit();
    },
    canCalculate: valid && !saving && !proposal,
    onCalculate,
    proposal: proposal && view && {
      ...view,
      spokenTitle: spokenText(view.title, t),
      warning: proposal.warning && t(`warnings.${proposal.warning}`),
      paces: pacesForVdot(proposal.update.kind === 'keep' ? (proposal.shown.back ?? proposal.shown.result) : proposal.update.vdot),
    },
    scrollRef,
    // It appears below the form, while the pinned button already offers the update.
    onProposalLayout: ({ nativeEvent }: LayoutChangeEvent) =>
      scrollRef.current?.scrollTo({ y: nativeEvent.layout.y - insets.top - theme.space.md, animated: false }),
    saving,
    error,
    onUpdate,
    alone,
    // Opened from a link there is nothing to go back to.
    onClose: () => (router.canGoBack() ? router.back() : router.replace('/pace')),
  };
}
