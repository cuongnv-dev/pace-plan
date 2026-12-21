import { FunctionsFetchError, FunctionsHttpError, isAuthApiError, isAuthRetryableFetchError } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';

import i18n from '@/i18n';
import { forgetInstall } from '@/monitoring/analytics';
import { reportFailure } from '@/monitoring/errors';

import { e2eToken } from './e2eToken';
import { forgetSession, storedSession, supabase } from './supabase';

/** Where Supabase sends the browser back after Google; listed in supabase/config.jsonc additional_redirect_urls. */
const REDIRECT = 'paceplan://auth/callback';

export type SignInError = 'cancelled' | 'failed' | 'network';
export type SignInResult = { ok: true } | { ok: false; error: SignInError };

/** Only a fixed `ERR_…` code (Apple's): any other code or message could hold user text. */
const fixedCode = (error: unknown): string | undefined => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && /^ERR_[A-Z_]+$/.test(code) ? code : undefined;
};

const failure = (error: unknown): SignInResult => {
  // supabase-js counts a 5xx as a fetch error too, but then the network works: only a missing answer has no status.
  if (isAuthRetryableFetchError(error) && !error.status) return { ok: false, error: 'network' };
  const answered = isAuthApiError(error) || isAuthRetryableFetchError(error);
  reportFailure('auth', answered ? { status: error.status, code: error.code } : { code: fixedCode(error) });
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

/** False where the system has no Sign in with Apple (the button is then hidden). Never throws. */
export async function appleSignInAvailable(): Promise<boolean> {
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

/** Native Sign in with Apple: Apple gets the hash of a random nonce, Supabase the raw one. Never throws. */
export async function signInWithApple(): Promise<SignInResult> {
  try {
    const nonce = randomUUID();
    const credential = await AppleAuthentication.signInAsync({
      // Only the email: nothing in the app uses the name.
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: await digestStringAsync(CryptoDigestAlgorithm.SHA256, nonce),
    });
    if (!credential.identityToken) return failure(null);
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce });
    return error ? failure(error) : { ok: true };
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return { ok: false, error: 'cancelled' };
    return failure(error);
  }
}

/** Signs out this phone only, at once: the session is gone before anything is waited for, also if the app is closed now. */
export async function signOut(): Promise<void> {
  const session = forgetSession();
  // The client finds no session any more, so the one on the server is ended here. Without a network it stays there, unused.
  if (session) void supabase.auth.admin.signOut(session.access_token, 'local').catch(() => {});
  // The client clears what it keeps itself. Its start can wait for the network; a sign-in made meanwhile must stay.
  await supabase.auth.initialize();
  if (!storedSession()) await supabase.auth.signOut({ scope: 'local' });
}

/** Auth answers that the user of the stored session does not exist. */
async function accountGone(): Promise<boolean> {
  const { error } = await supabase.auth.getUser();
  return isAuthApiError(error) && error.code === 'user_not_found';
}

/** After a write refused for a missing row: the account may have been deleted on another phone, and then no retry can work. */
export async function leaveIfAccountGone(): Promise<void> {
  const userId = storedSession()?.user.id;
  if (!(await accountGone()) || storedSession()?.user.id !== userId) return; // signed out meanwhile
  void signOut();
  Alert.alert(i18n.t('errors.accountGone'));
}

export type DeleteAccountResult = { ok: true } | { ok: false; error: 'network' | 'failed' };

/** Deletes the account and all its data on the server (spec 7.10), then signs out. On failure the user stays signed in. */
export async function deleteAccount(): Promise<DeleteAccountResult> {
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) {
    // The account may be gone all the same: only the answer was lost, now or on an earlier try.
    if (!(await accountGone())) {
      if (error instanceof FunctionsFetchError) return { ok: false, error: 'network' };
      reportFailure('delete-account', error instanceof FunctionsHttpError ? { status: error.context.status } : {});
      return { ok: false, error: 'failed' };
    }
  }
  // Local only: the server already removed the user and their sessions, so this must not depend on the network.
  await signOut();
  try {
    forgetInstall();
  } catch {
    // The account is gone: this must not turn the deletion into a failure.
  }
  return { ok: true };
}
