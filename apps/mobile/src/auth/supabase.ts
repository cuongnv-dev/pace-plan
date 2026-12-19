import 'expo-sqlite/localStorage/install';
import './webCrypto';

import { createClient, type Session } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import type { Database } from './database.types';

// Read literally: Expo inlines EXPO_PUBLIC_* only when written out in full.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
// A missing value is a setup bug (copy .env.example to .env), not something a user can fix.
if (!url || !key) throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/mobile/.env');

// Development only: slows every request down, to see the loading states against the fast local stack (.env.example).
const delayMs = __DEV__ ? Number(process.env.EXPO_PUBLIC_API_DELAY_MS ?? 0) : 0;
const slowFetch: typeof fetch = async (...args) => {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return fetch(...args);
};

const storageKey = 'paceplan-session';

export const supabase = createClient<Database>(url, key, {
  auth: {
    storage: localStorage,
    storageKey,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
  global: delayMs ? { fetch: slowFetch } : undefined,
});

/** The session on the phone, read without waiting for the client, which first refreshes an expired token over the network. */
export const storedSession = (): Session | null => JSON.parse(localStorage.getItem(storageKey) ?? 'null');

// Refresh tokens only while the app is in front (Supabase guidance for React Native).
AppState.addEventListener('change', (state) => {
  if (state === 'active') void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});
