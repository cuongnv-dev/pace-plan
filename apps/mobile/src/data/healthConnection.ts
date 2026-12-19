import 'expo-sqlite/localStorage/install';

import { deviceId } from './health';

/** Kept on this phone only, per account: the anchor belongs to this phone's Apple Health. 'later': asked, not now. */
export type HealthConnection = { planId: number | null; anchor: string | null; syncedAt: string | null } | 'later';

// A backup restored on another phone brings this storage along. The device id is used only here: never sent, logged or reported.
const key = (userId: string) => `health:${deviceId()}:${userId}`;

export const getConnection = (userId: string): HealthConnection | null => JSON.parse(localStorage.getItem(key(userId)) ?? 'null');

export const setConnection = (userId: string, value: HealthConnection | null): void =>
  value === null ? localStorage.removeItem(key(userId)) : localStorage.setItem(key(userId), JSON.stringify(value));
