import type { IsoDate } from '@paceplan/core';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { toIsoDate } from '@/i18n/isoDate';

/** The runner's local date, read again when the app comes to the front: it may have stayed open overnight. */
export function useToday(): IsoDate {
  const [today, setToday] = useState(() => toIsoDate(new Date()));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(toIsoDate(new Date()));
    });
    return () => sub.remove();
  }, []);
  return today;
}
