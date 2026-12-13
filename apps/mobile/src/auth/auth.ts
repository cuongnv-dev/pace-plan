import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';

import { supabase } from './supabase';

/** Where Supabase sends the browser back after Google; listed in supabase/config.jsonc additional_redirect_urls. */
const REDIRECT = 'paceplan://auth/callback';

export type SignInError = 'cancelled' | 'failed' | 'network';
export type SignInResult = { ok: true } | { ok: false; error: SignInError };

const failure = (error: unknown): SignInResult => ({
  ok: false,
  error: isAuthRetryableFetchError(error) ? 'network' : 'failed',
});

/** Google sign-in in the system browser (PKCE): the browser returns a code, which becomes the session. */
export async function signInWithGoogle(): Promise<SignInResult> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: REDIRECT, skipBrowserRedirect: true },
  });
  if (error || !data.url) return failure(error);

  const result = await WebBrowser.openAuthSessionAsync(data.url, REDIRECT);
  if (result.type !== 'success') return { ok: false, error: 'cancelled' };

  // An error=… redirect (consent denied, provider misconfigured) carries no code.
  const code = new URL(result.url).searchParams.get('code');
  if (!code) return { ok: false, error: 'failed' };

  const exchange = await supabase.auth.exchangeCodeForSession(code);
  return exchange.error ? failure(exchange.error) : { ok: true };
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}
