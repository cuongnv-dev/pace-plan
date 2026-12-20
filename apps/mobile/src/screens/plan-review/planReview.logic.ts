import { formatKm, planVolume } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { formatDuration } from '@/components';
import type { PlanDraft } from '@/data/planDraft';

/** The texts of the review: FM plan name, summary, goal label and one line per warning (spec 7.4). */
export function reviewView({ plan, goal, minimums }: NonNullable<PlanDraft['checked']>, t: TFunction) {
  const warnings = [
    ...(minimums.fmOverPredicts ? (['fmOverPredicts'] as const) : []),
    ...minimums.warn,
    ...(plan.warnings ?? []),
  ];
  const volume = planVolume(plan);
  return {
    name: plan.fmPlan ? t(`planChoice.plans.${plan.fmPlan}.name`) : null,
    summary: t('planReview.summary', {
      ...volume,
      longKm: formatKm(Math.round(volume.longestKm * 10) * 100), // one decimal
    }),
    goal: t(`planReview.goal.${goal.label}`, { time: formatDuration(Math.round(goal.suggestedTimeS ?? 0)) }),
    warnings: warnings.map((code) => t(`planReview.warning.${code}`)),
  };
}
