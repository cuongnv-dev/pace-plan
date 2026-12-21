import { FM_SUGGEST, fmCalendar, formatKm, type FmPlanId, type FmSuggestion, type PlanInput, type SuggestReason } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { formatMinutes } from '@/i18n/formatMinutes';

export type PlanOptionData = {
  id: FmPlanId;
  name: string;
  description: string;
  /** Total and highest week, then the longest run. */
  size: string[];
  reasons: string[];
  suggested: boolean;
  /** Why this plan is not the main choice (D5h); null for the suggested one. */
  notMain: string | null;
  /** The plan has a full week of two runs (spec 7.4); the review says the same. */
  warning: string | null;
};

/** The offered FM plans for the choice screen: the suggested one first, then the rest in `offered` order. */
export function planOptions(s: FmSuggestion, input: PlanInput, t: TFunction): PlanOptionData[] {
  const weeks = fmCalendar(input.today, input.raceDate).weeks.length;
  const km = formatKm(input.currentKmPerWeek * 1000);
  const name = (id: FmPlanId) => t(`planChoice.plans.${id}.name`);
  const suggestedName = name(s.default);
  const fallback = () => {
    if (input.runsPerWeek < FM_SUGGEST.minRuns) return t('planChoice.reason.fallbackRuns', { minRuns: FM_SUGGEST.minRuns });
    // Basic is the fallback only when the plan for this many weeks (spec 7.3) is hidden; core says why.
    const wanted = weeks >= FM_SUGGEST.cycle4Weeks[0] ? 'cycle4' : '2Q';
    const tooBig = s.hidden.some(({ id, why }) => id === wanted && why === 'cannotFit');
    return t(`planChoice.reason.${tooBig ? 'fallbackKm' : 'fallbackSteady'}`, { plan: name(wanted) });
  };
  const reason = (r: SuggestReason) =>
    r === 'fallback' ? fallback() : t(`planChoice.reason.${r}`, { km, weeks, runs: input.runsPerWeek, duration: formatMinutes(input.longestRunMin ?? 0) });
  const notMain = (id: FmPlanId): string => {
    const p = { km, weeks, plan: suggestedName };
    if (s.pickedBy === 'noFast') return t('planChoice.notMain.noFast');
    if (s.pickedBy === 'lowKm') return t('planChoice.notMain.lowKm', p);
    // fallback: Basic, as no other plan both suits the runner's base and fits their weeks; steady: the 4-week cycle, for that base
    if (s.pickedBy === 'fallback' || s.pickedBy === 'steady' || id === 'basic') return t('planChoice.notMain.basic', p);
    if (id === 'final18Time' && s.default === 'final18') return t('planChoice.notMain.final18Time');
    if (s.pickedBy === 'final18') return t('planChoice.notMain.final18', p);
    return t('planChoice.notMain.window', p); // longWindow, shortWindow
  };
  const ordered = [...s.offered].sort((a, b) => Number(b.id === s.default) - Number(a.id === s.default)); // stable: keeps the rest in order
  return ordered.map(({ id, reasons, volume, twoRunWeek }) => {
    const suggested = id === s.default;
    return {
      id,
      name: name(id),
      description: t(`planChoice.plans.${id}.description`, { final18Km: FM_SUGGEST.final18.km }),
      size: [
        t('planChoice.volume', { totalKm: String(volume.totalKm).replace(/\B(?=\d{3}$)/, '.'), peakKm: volume.peakKm }),
        t('planChoice.longest', { longKm: formatKm(Math.round(volume.longestKm * 10) * 100) }), // one decimal
      ],
      reasons: suggested ? reasons.map(reason) : [],
      suggested,
      notMain: suggested ? null : notMain(id),
      warning: twoRunWeek ? t('planReview.warning.twoRunWeek') : null,
    };
  });
}
