import { weekday, type IsoDate } from '@paceplan/core';

import i18n from '@/i18n';

/** "2026-12-16" → "Thứ Tư 16 tháng 12". Built without Intl, as core's number formats. */
export const formatDate = (date: IsoDate): string =>
  i18n.t('date.day', { weekday: i18n.t(`date.weekday${weekday(date)}`), day: Number(date.slice(8, 10)), month: Number(date.slice(5, 7)) });

/** "2027-01-03" → "03/01" */
export const formatDayMonth = (date: IsoDate): string => date.slice(5).split('-').reverse().join('/');

/** "2027-04-20" → "20/04/2027" */
export const formatFullDate = (date: IsoDate): string => date.split('-').reverse().join('/');
