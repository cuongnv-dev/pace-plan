import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import vi from './vi';

// UI is Vietnamese only (spec 6); other languages are backlog. Add a locale file + resources entry to add one.
i18n.use(initReactI18next).init({
  lng: 'vi',
  fallbackLng: 'vi',
  resources: { vi: { translation: vi } },
  interpolation: { escapeValue: false }, // React already escapes
  initAsync: false, // resources are bundled, so t() works on first render
});

export default i18n;
