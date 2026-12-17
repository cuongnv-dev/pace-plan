import { pacesForVdot, shownVdot, vdotUpdate, type RaceResult, type ResultWarning, type VdotUpdate } from '@paceplan/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Keyboard, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUnistyles } from 'react-native-unistyles';

import { useSession } from '@/auth/SessionProvider';
import { toIsoDate, useResultForm } from '@/components';
import { usePlanData } from '@/data/PlanDataProvider';
import { correctVdot, removeVdot, saveVdot } from '@/data/vdotApi';

import { initialValues, proposalView, resultValues } from './newResult.logic';

type Proposal = {
  result: RaceResult;
  badConditions: boolean;
  shown: Parameters<typeof proposalView>[1];
  update: VdotUpdate;
  /** The result's age (spec 7.2), unless the `old` outcome says it. */
  warning?: ResultWarning;
  /** Set when a save stored the result but not its VDOT: the retry must not add a second result. */
  resultId?: number;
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
  // Kept from the start: the reload after a save changes the newest entry while this screen is still open.
  // A link opened before the data is there has nothing to fill in, and goes to the Pace tab.
  const [wrong] = useState(() => (editing && data?.vdotHistory[0]?.result ? data.vdotHistory[0] : null));
  const [badConditions, setBadConditions] = useState(wrong?.result?.badConditions ?? false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false); // `saving` is one render late for a double tap
  const mounted = useRef(true);
  // Set by a failed save, which may have written a part. Not reloaded before leaving: `before` would shift under the form.
  const reloadOnLeave = useRef<typeof reload | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const onEdit = () => {
    setProposal(null);
    setError(null);
  };
  const { form, valid, submit } = useResultForm({ onEdit, initial: wrong?.result ? resultValues(wrong.result) : initialValues(params) });
  const before = data?.vdotHistory[wrong ? 1 : 0];
  const nothingToUpdate = status === 'ready' && (editing ? !wrong : !before);

  useEffect(() => {
    if (nothingToUpdate) router.dismissTo('/pace'); // navigate would stack a second set of tabs
  }, [nothingToUpdate, router]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void reloadOnLeave.current?.(); // here, so the back gesture counts too
    };
  }, []);

  const onCalculate = () => {
    Keyboard.dismiss(); // show the proposal, not the keyboard
    const read = submit();
    const replaced = wrong ?? before;
    if (!read || !replaced) return;
    const { result } = read;
    const own = shownVdot(result.distanceM, result.durationS);
    const update = vdotUpdate({
      result: { vdot: own, date: result.date },
      badConditions,
      before: before ? { vdot: before.vdot, appliedOn: before.appliedOn, resultDate: before.result?.date ?? null } : null,
      on: wrong?.appliedOn ?? toIsoDate(new Date()),
    });
    const shown = { from: replaced.vdot, result: own, back: wrong ? before?.vdot : undefined };
    const old = update.kind === 'keep' && update.reason === 'old';
    const warning = read.warnings.find((w) => !(old && w === 'resultStale'));
    setProposal({ result, badConditions, shown, update, warning });
    setError(null); // of a save the form was edited during
    // Tell VoiceOver what happened.
    const { title, notes } = proposalView(update, shown, t);
    AccessibilityInfo.announceForAccessibility([`${title}.`, ...notes, ...(warning ? [t(`warnings.${warning}`)] : [])].join(' '));
  };

  const onUpdate = async () => {
    if (busy.current || !session || !proposal) return;
    const { result, resultId, update } = proposal;
    const write = (): ReturnType<typeof saveVdot> | null => {
      if (update.kind === 'keep') return wrong && removeVdot(wrong);
      const next = { result, badConditions: proposal.badConditions, vdot: update.vdot };
      return wrong ? correctVdot(wrong, next) : saveVdot({ userId: session.user.id, ...next, resultId });
    };
    const writing = write();
    if (!writing) return; // a new result that changes nothing is not saved
    busy.current = true;
    setSaving(true);
    setError(null);
    const saved = await writing;
    reloadOnLeave.current = saved.ok ? null : reload;
    if (saved.ok) await reload();
    if (!mounted.current) return; // signed out meanwhile: the route is not ours now
    if (saved.ok) return router.dismissTo('/pace');
    busy.current = false;
    setSaving(false);
    setProposal((now) => now && { ...now, resultId: saved.resultId }); // null: the form was edited meanwhile
    setError(t(saved.error === 'network' ? 'errors.saveNetwork' : 'errors.saveFailed'));
  };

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
    canCalculate: valid && !saving,
    onCalculate,
    proposal: proposal && {
      ...proposalView(proposal.update, proposal.shown, t),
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
    // Opened from a link there is nothing to go back to.
    onClose: () => (router.canGoBack() ? router.back() : router.replace('/pace')),
  };
}
