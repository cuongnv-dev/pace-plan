import { FunctionsFetchError, FunctionsHttpError, isAuthApiError, isAuthRetryableFetchError } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';

import { forgetInstall } from '@/monitoring/analytics';
import { reportFailure } from '@/monitoring/errors';

import { e2eToken } from './e2eToken';
import { supabase } from './supabase';

/** Where Supabase sends the browser back after Google; listed in supabase/config.jsonc additional_redirect_urls. */
const REDIRECT = 'paceplan://auth/callback';

export type SignInError = 'cancelled' | 'failed' | 'network';
export type SignInResult = { ok: true } | { ok: false; error: SignInError };

const failure = (error: unknown): SignInResult => {
  if (isAuthRetryableFetchError(error)) return { ok: false, error: 'network' };
  reportFailure('auth', isAuthApiError(error) ? { status: error.status, code: error.code } : {});
  return { ok: false, error: 'failed' };
};

/** Google sign-in in the system browser (PKCE): the browser returns a code, which becomes the session. Never throws. */
export async function signInWithGoogle(): Promise<SignInResult> {
  try {
    return await googleFlow();
  } catch (error) {
    // e.g. a browser session already open, or an unparsable redirect: the user can simply try again.
    return failure(error);
  }
}

async function googleFlow(): Promise<SignInResult> {
  // E2E builds only: Google cannot be automated. The server still verifies this token, so it opens nothing.
  const token = e2eToken();
  if (token) {
    const { error } = await supabase.auth.setSession({ access_token: token, refresh_token: 'e2e' });
    return error ? failure(error) : { ok: true };
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: REDIRECT, skipBrowserRedirect: true },
  });
  if (error || !data.url) return failure(error);

  const result = await WebBrowser.openAuthSessionAsync(data.url, REDIRECT);
  if (result.type !== 'success') return { ok: false, error: 'cancelled' };

  // An error=… redirect (consent denied, provider misconfigured) carries no code.
  const code = new URL(result.url).searchParams.get('code');
  if (!code) return failure(null);

  const exchange = await supabase.auth.exchangeCodeForSession(code);
  return exchange.error ? failure(exchange.error) : { ok: true };
}

/** Signs out this phone only: the session is removed first, so it works offline. */
export async function signOut(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' });
}

export type DeleteAccountResult = { ok: true } | { ok: false; error: 'network' | 'failed' };

/** Deletes the account and all its data on the server (spec 7.10), then signs out. On failure the user stays signed in. */
export async function deleteAccount(): Promise<DeleteAccountResult> {
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) {
    // The account may be gone all the same: only the answer was lost, now or on an earlier try.
    const { error: noUser } = await supabase.auth.getUser();
    const gone = isAuthApiError(noUser) && noUser.code === 'user_not_found';
    if (!gone) {
      if (error instanceof FunctionsFetchError) return { ok: false, error: 'network' };
      reportFailure('delete-account', error instanceof FunctionsHttpError ? { status: error.context.status } : {});
      return { ok: false, error: 'failed' };
    }
  }
  // Local only: the server already removed the user and their sessions, so this must not depend on the network.
  await supabase.auth.signOut({ scope: 'local' });
  try {
    forgetInstall();
  } catch {
    // The account is gone: this must not turn the deletion into a failure.
  }
  return { ok: true };
}
