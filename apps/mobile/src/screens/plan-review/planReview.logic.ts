import { formatKm, sessionKm, weekSessionsKm } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { formatDuration } from '@/components';
import type { PlanDraft } from '@/data/planDraft';
import { planWeeks } from '@/screens/plan-generating/generating.logic';

/** The texts of the review: FM plan name, summary, goal label and one line per warning (spec 7.4). */
export function reviewView({ plan, goal, minimums }: NonNullable<PlanDraft['checked']>, t: TFunction) {
  const warnings = [
    ...(minimums.finishGoal ? (['finishGoal'] as const) : []),
    ...(minimums.fmOverPredicts ? (['fmOverPredicts'] as const) : []),
    ...minimums.warn,
    ...(plan.warnings ?? []),
  ];
  // Every run but the race: a quality session with warm-up is often longer than plan.maxLongRunKm, the `long` kind only (D5k).
  const longest = Math.max(0, ...plan.weeks.flatMap((w) => w.sessions).filter((s) => s.kind !== 'race').map(sessionKm));
  return {
    name: plan.fmPlan ? t(`planChoice.plans.${plan.fmPlan}.name`) : null,
    summary: t('planReview.summary', {
      weeks: planWeeks(plan),
      peakKm: Math.max(...plan.weeks.map(weekSessionsKm)), // km of the sessions, not plan.peakKm (D5k)
      longKm: formatKm(Math.round(longest * 10) * 100), // one decimal
    }),
    goal: t(`planReview.goal.${goal.label}`, { time: formatDuration(Math.round(goal.suggestedTimeS ?? 0)) }),
    warnings: warnings.map((code) => t(`planReview.warning.${code}`)),
  };
}
