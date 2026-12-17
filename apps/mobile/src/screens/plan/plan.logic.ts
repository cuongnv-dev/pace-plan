import { planVolume, type Plan, type PlanInput } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { formatDuration } from '@/components';
import { formatFullDate } from '@/i18n/formatDate';

/** The lines on top of the screen: goal and FM plan name, race date and goal time, weeks and highest week km (D5k). */
export const planSummary = ({ input, plan }: { input: PlanInput; plan: Plan }, t: TFunction) => ({
  name: plan.fmPlan ? t('plan.fm', { plan: t(`planChoice.plans.${plan.fmPlan}.name`) }) : t('plan.hm'),
  race: t('plan.race', { date: formatFullDate(plan.raceDate), time: formatDuration(input.goalTimeS) }),
  volume: t('plan.volume', planVolume(plan)),
});
