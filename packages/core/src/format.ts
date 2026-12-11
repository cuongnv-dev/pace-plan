/**
 * Distance in meters → km in Vietnamese style: decimal comma, up to 3 decimals, no thousands separator ("42,195").
 * Built without Intl so Hermes and Node give the same string.
 */
export const formatKm = (meters: number): string => String(Math.round(meters) / 1000).replace('.', ',');
