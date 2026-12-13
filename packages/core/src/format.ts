/**
 * Distance in meters → km in Vietnamese style: decimal comma, up to 3 decimals, no thousands separator ("42,195").
 * Built without Intl so Hermes and Node give the same string.
 */
export const formatKm = (meters: number): string => String(Math.round(meters) / 1000).replace('.', ',');

/** Seconds → "5:12". Rounds to whole seconds first so 299.6 gives 5:00, never 4:60. */
export const formatMinSec = (seconds: number): string => {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Seconds per km → "5:12/km". */
export const formatPace = (secPerKm: number): string => `${formatMinSec(secPerKm)}/km`;

/** Seconds per km → km/h, one decimal. Callers pass computed paces, which are always positive and finite. */
export const speedKmh = (secPerKm: number): number => Math.round(36000 / secPerKm) / 10;

/** One decimal with a comma, Vietnamese style ("52,0"). */
export const formatOneDecimal = (n: number): string => n.toFixed(1).replace('.', ',');
