import { formatKm, formatPace, type RunLog } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { paceParts } from '@/components';
import { formatMinutes } from '@/i18n/formatMinutes';
import { toTime } from '@/i18n/isoDate';

/** The km and the time of a run, the same on every screen: "5,21 km" and "28 phút 52 giây". */
export function runSize(run: RunLog, t: TFunction): { km: string; time: string } {
  const seconds = run.durationS % 60;
  return {
    km: t('session.km', { km: formatKm(Math.round(run.distanceM / 10) * 10) }),
    time: [formatMinutes((run.durationS - seconds) / 60), ...(seconds ? [t('session.seconds', { s: seconds })] : [])].join(' '),
  };
}

/** A synced run in words: "8,2 km · 45 phút", "06:12 · 5:29/km · nhịp tim 148", and both as VoiceOver reads them. */
export function runText(run: RunLog, t: TFunction): { title: string; detail: string; label: string } {
  const { km, time } = runSize(run, t);
  const start = toTime(new Date(run.startedAt));
  const secPerKm = run.durationS / (run.distanceM / 1000);
  const pace = formatPace(secPerKm);
  const heartRate = run.avgHr === null ? [] : [t('runs.heartRate', { bpm: run.avgHr })];
  const spokenPace = t('session.spokenPace', { pace: t('zones.spokenPace', paceParts(secPerKm)) });
  return {
    title: [km, time].join(' · '),
    detail: [start, pace, ...heartRate].join(' · '),
    label: [km, time, start, spokenPace, ...heartRate].join(', '),
  };
}
