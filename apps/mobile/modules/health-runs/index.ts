import { requireNativeModule } from 'expo';

/** `durationS` leaves pauses out; `endMs` does not. */
export type HealthRun = { uuid: string; startMs: number; endMs: number; durationS: number; distanceM: number | null; avgHr: number | null };

type HealthRunsModule = {
  isAvailable(): boolean;
  /** iOS's id of this phone for our apps; another phone restored from its backup has another one. */
  deviceId(): string | null;
  /** iOS shows its sheet once; later calls return at once. */
  requestAccess(): Promise<void>;
  /** Rejects with `ERR_HEALTH_LOCKED` while the phone is locked, else `ERR_HEALTH`. */
  readRuns(sinceMs: number, anchor: string | null): Promise<{ runs: HealthRun[]; deleted: string[]; anchor: string }>;
};

export const { isAvailable, deviceId, requestAccess, readRuns } = requireNativeModule<HealthRunsModule>('HealthRuns');
