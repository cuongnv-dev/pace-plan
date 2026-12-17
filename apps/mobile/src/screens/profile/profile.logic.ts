import type { TFunction } from 'i18next';

import { formatDuration, personalValues } from '@/components';
import type { PlanData, Profile } from '@/data/planApi';
import { formatFullDate } from '@/i18n/formatDate';
import { planSummary } from '@/screens/plan/plan.logic';

/** The personal card: who, then the body; empty fields are left out, and so is a line without any. */
export function personalLines(profile: Profile | null, t: TFunction): string[] {
  const { name, sex, birthYear, weightKg, heightCm } = personalValues(profile);
  return [
    [name, sex && t(`profile.${sex}`), birthYear],
    [weightKg && t('profileTab.weight', { kg: weightKg }), heightCm && t('profileTab.height', { cm: heightCm })],
  ]
    .map((fields) => fields.filter(Boolean).join(' · '))
    .filter(Boolean);
}

/** The goal row: goal with the FM plan name, race date and goal time, then the runs per week. */
export function goalView(active: Pick<NonNullable<PlanData['active']>, 'input' | 'plan'> | null, t: TFunction): { label: string; detail?: string } {
  if (!active) return { label: t('today.noPlan') };
  const { input, plan } = active;
  return {
    label: [planSummary(active, t).name, formatFullDate(plan.raceDate), formatDuration(input.goalTimeS)].join(' · '),
    detail: t('profileTab.runs', { runs: input.runsPerWeek }),
  };
}
