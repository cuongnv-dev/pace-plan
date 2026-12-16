import { suggestFmPlan, type FmPlanId } from '@paceplan/core';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getPlanDraft, patchPlanDraft } from '@/data/planDraft';

import { planOptions } from './planChoice.logic';

/** Reads the draft once: a later step clears it while this screen is still mounted underneath. suggestFmPlan throws for HM. */
function start() {
  const input = getPlanDraft().input;
  if (!input || input.goal !== 'FM') return null;
  const suggestion = suggestFmPlan(input);
  const earlier = suggestion.offered.some((o) => o.id === input.fmPlan) ? input.fmPlan : undefined;
  return { input, suggestion, initial: earlier ?? suggestion.default };
}

/** FM plan choice step of create-plan. */
export function usePlanChoiceScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [begin] = useState(start);
  const [selected, setSelected] = useState<FmPlanId | undefined>(begin?.initial);

  useEffect(() => {
    if (!begin) router.replace('/create-plan');
  }, [begin, router]);

  const save = (fmPlan: FmPlanId) => begin && patchPlanDraft({ input: { ...begin.input, fmPlan } });
  const onSelect = (id: FmPlanId) => {
    setSelected(id);
    save(id); // at once, so going back before "Tiếp tục" loses nothing
  };
  const onContinue = () => {
    if (!selected) return;
    save(selected);
    router.push('/create-plan/generating' as Href); // the route comes in Task 7
  };

  return {
    options: begin ? planOptions(begin.suggestion, begin.input, t).map((o) => ({ ...o, checked: o.id === selected, onSelect: () => onSelect(o.id) })) : [],
    onContinue,
  };
}
