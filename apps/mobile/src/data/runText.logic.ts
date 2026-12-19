import { formatKm, formatPace, type RunLog } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { formatMinutes } from '@/i18n/formatMinutes';
import { toTime } from '@/i18n/isoDate';

/** A synced run in words: "8,2 km · 45 phút", "06:12 · 5:29/km · nhịp tim 148", and both as VoiceOver reads them. */
export function runText(run: RunLog, t: TFunction): { title: string; detail: string; label: string } {
  const size = [t('session.km', { km: formatKm(Math.round(run.distanceM / 100) * 100) }), formatMinutes(run.durationS / 60)];
  const start = toTime(new Date(run.startedAt));
  const pace = formatPace(run.durationS / (run.distanceM / 1000));
  const heartRate = run.avgHr === null ? [] : [t('runs.heartRate', { bpm: run.avgHr })];
  const [min, sec] = pace.replace('/km', '').split(':').map(Number);
  const spokenPace = t('session.spokenPace', { pace: t('zones.spokenPace', { min, sec }) });
  return {
    title: size.join(' · '),
    detail: [start, pace, ...heartRate].join(' · '),
    label: [...size, start, spokenPace, ...heartRate].join(', '),
  };
}
