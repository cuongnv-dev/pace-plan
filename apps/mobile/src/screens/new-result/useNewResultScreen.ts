import { pacesForVdot, shownVdot, vdotUpdate, type RaceResult, type VdotUpdate } from '@paceplan/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Keyboard, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUnistyles } from 'react-native-unistyles';

import { useSession } from '@/auth/SessionProvider';
import { toIsoDate, useResultForm } from '@/components';
import { usePlanData } from '@/data/PlanDataProvider';
import { saveVdot } from '@/data/vdotApi';

import { initialValues, proposalView } from './newResult.logic';

type Proposal = {
  result: RaceResult;
  badConditions: boolean;
  /** The VDOT in force and the result's own. */
  shown: { from: number; result: number };
  update: VdotUpdate;
  /** Over 6 weeks old (spec 7.2). Over 12 weeks the `old` outcome says it. */
  aging: boolean;
  /** Set when a save stored the result but not its VDOT: the retry must not add a second result. */
  resultId?: number;
};

/** New result: what it does to the VDOT (spec 7.5), and the update once the runner confirms it. */
export function useNewResultScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useUnistyles(); // scrollTo takes a number, not a style
  const params = useLocalSearchParams<{ distance?: string; date?: string }>();
  const { session } = useSession();
  const { status, data, reload } = usePlanData();
  const [badConditions, setBadConditions] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false); // `saving` is one render late for a double tap
  const mounted = useRef(true);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const onEdit = () => {
    setProposal(null);
    setError(null);
  };
  const { form, valid, submit } = useResultForm({ onEdit, initial: initialValues(params) });
  const current = data?.vdotHistory[0];
  const noVdot = status === 'ready' && !current;

  useEffect(() => {
    if (noVdot) router.dismissTo('/pace'); // navigate would stack a second set of tabs
  }, [noVdot, router]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const onCalculate = () => {
    Keyboard.dismiss(); // show the proposal, not the keyboard
    const read = submit();
    if (!read || !current) return;
    const { result } = read;
    const own = shownVdot(result.distanceM, result.durationS);
    const update = vdotUpdate({
      result: { vdot: own, date: result.date },
      badConditions,
      before: { vdot: current.vdot, appliedOn: current.appliedOn, resultDate: current.result?.date ?? null },
      on: toIsoDate(new Date()),
    });
    const shown = { from: current.vdot, result: own };
    const aging = read.warnings.includes('resultAging');
    setProposal({ result, badConditions, shown, update, aging });
    setError(null); // of a save the form was edited during
    // Tell VoiceOver what happened.
    const { title, notes } = proposalView(update, shown, t);
    AccessibilityInfo.announceForAccessibility([`${title}.`, ...notes, ...(aging ? [t('warnings.resultAging')] : [])].join(' '));
  };

  const onUpdate = async () => {
    if (busy.current || !session || !proposal || proposal.update.kind === 'keep') return;
    busy.current = true;
    setSaving(true);
    setError(null);
    const { result, resultId, update } = proposal;
    const saved = await saveVdot({ userId: session.user.id, result, badConditions: proposal.badConditions, vdot: update.vdot, resultId });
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
    noVdot,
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
      warning: proposal.aging ? t('warnings.resultAging') : undefined,
      paces: pacesForVdot(proposal.update.kind === 'keep' ? proposal.shown.result : proposal.update.vdot),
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
