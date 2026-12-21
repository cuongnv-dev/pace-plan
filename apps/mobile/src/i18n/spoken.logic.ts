import type { TFunction } from 'i18next';

const value = (number: string) => Number(number.replace(',', '.'));

/**
 * A text of the screen as VoiceOver should say it: it skips "–", "→" and "·", so two numbers run together, and reads "3:30" as half past three.
 * Dates, "km/h" and "km/tuần" it reads well. Not for a time of day: "06:12" would become minutes and seconds.
 */
export function spokenText(text: string, t: TFunction): string {
  const time = (_: string, h: string | undefined, m: string, s: string) =>
    [
      ...(Number(h ?? 0) ? [t('time.hours', { h: Number(h) })] : []),
      ...(Number(m) ? [t('time.minutes', { m: Number(m) })] : []),
      ...(Number(s) ? [t('session.seconds', { s: Number(s) })] : []),
    ].join(' ');
  return text
    .replace(/(?:(\d+):)?(\d+):(\d\d)/g, time) // first: a range or "/km" may follow it
    .replace(/(\d+(?:,\d+)?) → (\d+(?:,\d+)?)/g, (_, from: string, to: string) => t(value(to) < value(from) ? 'spoken.down' : 'spoken.up', { from, to }))
    .replace(/(\d|giờ|phút|giây) ?– ?(?=\d)/g, `$1 ${t('spoken.to')} `)
    .replace(/(\d)\/(?=\d+(?:,\d+)? km)/g, `$1 ${t('spoken.of')} `)
    .replace(/(\d)%/g, `$1 ${t('spoken.percent')}`)
    .replace(/\/km\b/g, ` ${t('spoken.perKm')}`)
    .replace(/ · /g, ', ');
}
