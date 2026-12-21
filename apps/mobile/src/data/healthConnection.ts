import 'expo-sqlite/localStorage/install';

import { readStored } from '@/auth/readStored';

import { deviceId } from './health';

/**
 * Kept on this phone only, per account: the anchor belongs to this phone's Apple Health. 'later': asked, not now.
 * `empty`: the last sync read everything and found no run, so access may be off; the next one reads everything too.
 * `version`: of what the last sync stores of a run; none for an older app.
 */
export type HealthConnection = { planId: number | null; anchor: string | null; syncedAt: string | null; empty?: boolean; version?: number } | 'later';

// A backup restored on another phone brings this storage along. The device id is used only here: never sent, logged or reported.
// iOS may have no id for a moment: then there is no connection, since it could not be told whose it is.
const key = (userId: string) => {
  const device = deviceId();
  return device === null ? null : `health:${device}:${userId}`;
};

export function getConnection(userId: string): HealthConnection | null {
  const k = key(userId);
  return k === null ? null : readStored(k);
}

export function setConnection(userId: string, value: HealthConnection | null): void {
  const k = key(userId);
  if (k === null) return;
  if (value === null) localStorage.removeItem(k);
  else localStorage.setItem(k, JSON.stringify(value));
}
