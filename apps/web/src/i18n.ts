import i18n from 'i18next';

import vi from '../../mobile/src/i18n/vi';

// The app's own texts, without react-i18next: "@/i18n" of the app files the site shares points here (vite.config.ts).
i18n.init({ lng: 'vi', resources: { vi: { translation: vi } }, interpolation: { escapeValue: false }, initAsync: false });

export default i18n;
