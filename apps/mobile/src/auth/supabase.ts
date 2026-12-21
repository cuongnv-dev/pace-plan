import 'expo-sqlite/localStorage/install';
import './webCrypto';

import { createClient, type Session } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import type { Database } from './database.types';
import { readStored } from './readStored';

// Read literally: Expo inlines EXPO_PUBLIC_* only when written out in full.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
// A missing value is a setup bug (copy .env.example to .env), not something a user can fix.
if (!url || !key) throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/mobile/.env');

const storageKey = 'paceplan-session';

/** The session on the phone, read without waiting for the client, which first refreshes an expired token over the network. */
export const storedSession = (): Session | null => {
  const session = readStored<Session>(storageKey);
  return typeof session?.user?.id === 'string' ? session : null; // the client itself removes one of another shape
};

const forgotten = new Set<() => void>();
/** Tells at once when the session is forgotten; the client's own SIGNED_OUT can come much later. Returns the unsubscribe. */
export const onSessionForgotten = (listener: () => void) => {
  forgotten.add(listener);
  return () => void forgotten.delete(listener);
};

/** Removes the session from the phone, without waiting for the client. Returns the removed one. */
export function forgetSession(): Session | null {
  const session = storedSession();
  localStorage.removeItem(storageKey);
  forgotten.forEach((listener) => listener());
  return session;
}

/** How long one request may take, its answer included; also a whole load. */
export const REQUEST_TIMEOUT_MS = 15_000;

// Development only: slows every request down, to see the loading states against the fast local stack (.env.example).
const delayMs = __DEV__ ? Number(process.env.EXPO_PUBLIC_API_DELAY_MS ?? 0) : 0;

/** `fetch` with an end: iOS would wait forever. No caller passes a signal of its own. */
const timedFetch: typeof fetch = async (input, init) => {
  if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
  const abort = new AbortController();
  // Not cleared when the answer starts: its body can hang too. An abort after the end does nothing.
  setTimeout(() => abort.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: abort.signal });
  } catch (error) {
    // Expo rejects with a plain error; only by this name does PostgREST know not to send the request again.
    throw abort.signal.aborted ? Object.assign(new Error('Request timed out'), { name: 'AbortError' }) : error;
  }
};

/**
 * Gets a new token for the stored session and stores it, where the client reads it before every request.
 * Not by the client: after a failed refresh it answers with that failure for 60 s, and no public call passes that.
 */
const refreshStored = async (): Promise<boolean> => {
  const old = storedSession();
  if (!old) return false;
  try {
    const res = await timedFetch(new URL('/auth/v1/token?grant_type=refresh_token', url).href, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: old.refresh_token }),
    });
    const next = res.ok ? ((await res.json()) as Partial<Session>) : null;
    if (!next?.access_token || !next.refresh_token) return false;
    // Signed out, or refreshed by the client, meanwhile: a late answer must not bring this session back.
    if (storedSession()?.refresh_token === old.refresh_token) localStorage.setItem(storageKey, JSON.stringify({ ...old, ...next }));
    return true;
  } catch {
    return false;
  }
};
let refreshing: Promise<boolean> | null = null; // one refresh for all the requests of a load

/**
 * A data request refused with 401 is sent once more with a fresh token: the phone's clock can be wrong, or the client
 * is in its 60 s after a failed refresh. A 401 is never a write that ran: the token is refused before the statement, or
 * the statement for want of rights, and then PostgREST rolls it back.
 */
const refreshingFetch: typeof fetch = async (input, init) => {
  const userId = storedSession()?.user.id;
  const res = await timedFetch(input, init);
  if (res.status !== 401 || !userId || new URL(String(input)).pathname.startsWith('/auth/')) return res;
  refreshing ??= refreshStored().finally(() => (refreshing = null));
  const refreshed = await refreshing;
  const now = storedSession();
  if (!refreshed || now?.user.id !== userId) return res; // never one account's request with another's token
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${now.access_token}`);
  return timedFetch(input, { ...init, headers });
};

export const supabase = createClient<Database>(url, key, {
  auth: {
    storage: localStorage,
    storageKey,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
  global: { fetch: refreshingFetch },
});

// Refresh tokens only while the app is in front (Supabase guidance for React Native).
AppState.addEventListener('change', (state) => {
  if (state === 'active') void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});
