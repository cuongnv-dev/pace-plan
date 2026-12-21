import { formatPace, type RunLog } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { paceParts } from '@/components';
import { runSize } from '@/data/runText.logic';
import { toTime } from '@/i18n/isoDate';

/** What Apple Health gave for a run, one row per figure; `spoken` is the row as VoiceOver reads it. */
export function runRows(run: RunLog, t: TFunction): { label: string; value: string; spoken: string }[] {
  const { km, time } = runSize(run, t);
  const secPerKm = run.durationS / (run.distanceM / 1000);
  const row = (label: string, value: string, spokenValue = value) => ({ label, value, spoken: `${label}, ${spokenValue}` });
  return [
    row(t('runs.start'), toTime(new Date(run.startedAt))),
    row(t('runs.distance'), km),
    row(t('runs.duration'), time),
    row(t('runs.avgPace'), formatPace(secPerKm), t('session.spokenPace', { pace: t('zones.spokenPace', paceParts(secPerKm)) })),
    ...(run.avgHr === null ? [] : [row(t('runs.avgHr'), String(run.avgHr))]),
  ];
}
