import { requireNativeModule } from 'expo';

export type HealthRun = { uuid: string; startMs: number; durationS: number; distanceM: number | null; avgHr: number | null };

type HealthRunsModule = {
  isAvailable(): boolean;
  /** iOS shows its sheet once; later calls return at once. */
  requestAccess(): Promise<void>;
  /** Rejects with `ERR_HEALTH_LOCKED` while the phone is locked, else `ERR_HEALTH`. */
  readRuns(sinceMs: number, anchor: string | null): Promise<{ runs: HealthRun[]; deleted: string[]; anchor: string }>;
};

export const { isAvailable, requestAccess, readRuns } = requireNativeModule<HealthRunsModule>('HealthRuns');
