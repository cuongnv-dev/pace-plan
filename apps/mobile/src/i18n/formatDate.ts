import { weekday, type IsoDate } from '@paceplan/core';

import i18n from '@/i18n';

/** "2026-12-16" → "Thứ Tư 16 tháng 12". Built without Intl, as core's number formats. */
export const formatDate = (date: IsoDate): string =>
  i18n.t('date.day', { weekday: i18n.t(`date.weekday${weekday(date)}`), day: Number(date.slice(8, 10)), month: Number(date.slice(5, 7)) });
