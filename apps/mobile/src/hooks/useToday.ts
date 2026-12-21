import type { IsoDate } from '@paceplan/core';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { toIsoDate } from '@/i18n/isoDate';

/** The runner's local date, read again when the app comes to the front: it may have stayed open overnight. */
export const useToday = (): IsoDate => useTodayState()[0];

/** The same with its setter, for a screen that also reads the date again at other moments. */
export function useTodayState() {
  const [today, setToday] = useState<IsoDate>(() => toIsoDate(new Date()));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(toIsoDate(new Date()));
    });
    return () => sub.remove();
  }, []);
  return [today, setToday] as const;
}
