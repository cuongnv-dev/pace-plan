import i18n from '@/i18n';

/** Minutes → "45 phút", "2 giờ 30 phút", "2 giờ". */
export function formatMinutes(min: number): string {
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return i18n.t('time.minutes', { m });
  return m === 0 ? i18n.t('time.hours', { h }) : i18n.t('time.hoursMinutes', { h, m });
}
