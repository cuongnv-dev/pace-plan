import { formatOneDecimal, planVolume } from '@paceplan/core';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import { getPlanDraft, patchPlanDraft } from '@/data/planDraft';
import { toIsoDate } from '@/i18n/isoDate';

import { GENERATING_STEP_MS, GENERATING_STEPS, startGenerating } from './generating.logic';

/** Generating step of create-plan: builds the plan once, then shows what was done, one step a second. Saves nothing. */
export function usePlanGeneratingScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [start] = useState(() => startGenerating(getPlanDraft().input, toIsoDate(new Date())));
  const [done, setDone] = useState(0);
  const [spins, setSpins] = useState(false); // still until iOS says Reduce Motion is off

  const running = 'checked' in start && done < GENERATING_STEPS.length;
  const finished = 'checked' in start && !running;

  useEffect(() => {
    if ('backTo' in start) {
      if ('input' in start) patchPlanDraft({ input: start.input });
      if (start.backTo === '/create-plan') router.dismissTo(start.backTo); // the step that is there: replace would stack a second one
      else router.replace(start.backTo);
      return;
    }
    patchPlanDraft({ input: start.input, checked: start.checked });
    AccessibilityInfo.announceForAccessibility(t('generating.title'));
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => setSpins(!reduced));
  }, [start, router, t]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setDone((n) => n + 1), GENERATING_STEP_MS);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (!finished) return;
    AccessibilityInfo.announceForAccessibility(t('generating.finished'));
    router.replace('/create-plan/review');
  }, [finished, router, t]);

  if (!('checked' in start)) return { steps: [], done, spins };
  const params = { vdot: formatOneDecimal(start.input.vdot), weeks: planVolume(start.checked.plan).weeks };
  return {
    steps: GENERATING_STEPS.slice(0, done + 1).map((key, i) => ({ key, text: t(`generating.${key}`, params), done: i < done })),
    done,
    spins,
  };
}
