import { AuthApiError, AuthRetryableFetchError, FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';

import { forgetInstall } from '@/monitoring/analytics';
import { reportFailure } from '@/monitoring/errors';

import { appleSignInAvailable, deleteAccount, leaveIfAccountGone, signInWithApple, signInWithGoogle, signOut } from '../auth';
import { e2eToken } from '../e2eToken';
import { forgetSession, storedSession, supabase } from '../supabase';

jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  isAvailableAsync: jest.fn(),
  signInAsync: jest.fn(),
}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  randomUUID: jest.fn(),
  digestStringAsync: jest.fn(),
}));
jest.mock('@/monitoring/analytics', () => ({ forgetInstall: jest.fn() }));
jest.mock('@/monitoring/errors', () => ({ reportFailure: jest.fn() }));
jest.mock('../e2eToken', () => ({ e2eToken: jest.fn(() => null) }));

const auth = jest.mocked(supabase.auth);
const invoke = jest.mocked(supabase.functions.invoke);
const browser = jest.mocked(WebBrowser.openAuthSessionAsync);
const apple = jest.mocked(AppleAuthentication);
const crypto = jest.mocked(Crypto);
const REDIRECT = 'paceplan://auth/callback';
const GOOGLE_URL = 'https://auth.test/authorize?provider=google';

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(e2eToken).mockReturnValue(null);
  auth.signInWithOAuth.mockResolvedValue({ data: { provider: 'google', url: GOOGLE_URL }, error: null } as never);
  auth.exchangeCodeForSession.mockResolvedValue({ data: {}, error: null } as never);
  crypto.randomUUID.mockReturnValue('raw-nonce' as never);
  crypto.digestStringAsync.mockResolvedValue('hashed-nonce');
  apple.signInAsync.mockResolvedValue({ identityToken: 'apple-jwt' } as never);
  auth.signInWithIdToken.mockResolvedValue({ data: {}, error: null } as never);
});

describe('signInWithGoogle', () => {
  it('an E2E build signs in with the token from the launch argument, without a browser', async () => {
    jest.mocked(e2eToken).mockReturnValue('jwt');
    auth.setSession.mockResolvedValue({ data: {}, error: null } as never);
    await expect(signInWithGoogle()).resolves.toEqual({ ok: true });
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'jwt', refresh_token: 'e2e' });
    expect(browser).not.toHaveBeenCalled();
  });

  it('returns failed, not an exception, when the server refuses the E2E token', async () => {
    jest.mocked(e2eToken).mockReturnValue('bad');
    auth.setSession.mockResolvedValue({ data: {}, error: new AuthApiError('bad jwt', 401, 'bad_jwt') } as never);
    await expect(signInWithGoogle()).resolves.toEqual({ ok: false, error: 'failed' });
  });

  it('opens Google in the browser and exchanges the returned code for a session', async () => {
    browser.mockResolvedValue({ type: 'success', url: `${REDIRECT}?code=abc` });
    await expect(signInWithGoogle()).resolves.toEqual({ ok: true });
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: REDIRECT, skipBrowserRedirect: true },
    });
    expect(browser).toHaveBeenCalledWith(GOOGLE_URL, REDIRECT);
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('abc');
  });

  it.each(['cancel', 'dismiss'] as const)('returns cancelled when the user closes the browser (%s)', async (type) => {
    browser.mockResolvedValue({ type } as WebBrowser.WebBrowserAuthSessionResult);
    await expect(signInWithGoogle()).resolves.toEqual({ ok: false, error: 'cancelled' });
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('returns failed when Google comes back with an error or without a code (Review Focus 4)', async () => {
    browser.mockResolvedValue({ type: 'success', url: `${REDIRECT}?error=access_denied` });
    await expect(signInWithGoogle()).resolves.toEqual({ ok: false, error: 'failed' });
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('returns failed when the code exchange is refused', async () => {
    browser.mockResolvedValue({ type: 'success', url: `${REDIRECT}?code=old` });
    auth.exchangeCodeForSession.mockResolvedValue({ data: {}, error: new AuthApiError('expired', 400, 'flow_state_expired') } as never);
    await expect(signInWithGoogle()).resolves.toEqual({ ok: false, error: 'failed' });
  });

  it('returns failed instead of throwing when the browser cannot open (final review #1)', async () => {
    browser.mockRejectedValue(new Error('Another web browser is already open'));
    await expect(signInWithGoogle()).resolves.toEqual({ ok: false, error: 'failed' });
  });

  it('returns network when Supabase cannot be reached', async () => {
    auth.signInWithOAuth.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('offline', 0) } as never);
    await expect(signInWithGoogle()).resolves.toEqual({ ok: false, error: 'network' });
    expect(browser).not.toHaveBeenCalled();
  });
});

const appleError = (code: string) => Object.assign(new Error('The user canceled the authorization attempt'), { code });

describe('signInWithApple', () => {
  it('asks Apple for the email and the SHA-256 of a random nonce, and gives Supabase the raw nonce', async () => {
    await expect(signInWithApple()).resolves.toEqual({ ok: true });
    expect(crypto.digestStringAsync).toHaveBeenCalledWith('SHA-256', 'raw-nonce');
    expect(apple.signInAsync).toHaveBeenCalledWith({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL], nonce: 'hashed-nonce' });
    expect(auth.signInWithIdToken).toHaveBeenCalledWith({ provider: 'apple', token: 'apple-jwt', nonce: 'raw-nonce' });
  });

  it('returns cancelled when the user closes the Apple sheet', async () => {
    apple.signInAsync.mockRejectedValue(appleError('ERR_REQUEST_CANCELED'));
    await expect(signInWithApple()).resolves.toEqual({ ok: false, error: 'cancelled' });
    expect(auth.signInWithIdToken).not.toHaveBeenCalled();
  });

  it('returns failed, not an exception, when Apple fails or sends no identity token', async () => {
    apple.signInAsync.mockRejectedValue(appleError('ERR_REQUEST_FAILED'));
    await expect(signInWithApple()).resolves.toEqual({ ok: false, error: 'failed' });
    apple.signInAsync.mockResolvedValue({ identityToken: null } as never);
    await expect(signInWithApple()).resolves.toEqual({ ok: false, error: 'failed' });
    expect(auth.signInWithIdToken).not.toHaveBeenCalled();
  });

  it('returns network when Supabase cannot be reached, and failed when it refuses the token', async () => {
    auth.signInWithIdToken.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('offline', 0) } as never);
    await expect(signInWithApple()).resolves.toEqual({ ok: false, error: 'network' });
    auth.signInWithIdToken.mockResolvedValue({ data: {}, error: new AuthApiError('bad nonce', 400, 'bad_jwt') } as never);
    await expect(signInWithApple()).resolves.toEqual({ ok: false, error: 'failed' });
  });
});

describe('appleSignInAvailable', () => {
  it('asks the system, and is false when it cannot', async () => {
    apple.isAvailableAsync.mockResolvedValue(true);
    await expect(appleSignInAvailable()).resolves.toBe(true);
    apple.isAvailableAsync.mockRejectedValue(new Error('no module'));
    await expect(appleSignInAvailable()).resolves.toBe(false);
  });
});

describe('error reports', () => {
  it('reports a failed sign-in with the status and code of the refusal', async () => {
    browser.mockResolvedValue({ type: 'success', url: `${REDIRECT}?code=old` });
    auth.exchangeCodeForSession.mockResolvedValue({ data: {}, error: new AuthApiError('secret@mail.com', 400, 'flow_state_expired') } as never);
    await signInWithGoogle();
    expect(reportFailure).toHaveBeenCalledWith('auth', { status: 400, code: 'flow_state_expired' });
  });

  it('reports no code when the code of the error is free text', async () => {
    apple.signInAsync.mockRejectedValue(appleError('failed for jane@mail.com'));
    await signInWithApple();
    expect(reportFailure).toHaveBeenCalledWith('auth', {});
  });

  it('reports a redirect without a code', async () => {
    browser.mockResolvedValue({ type: 'success', url: `${REDIRECT}?error=access_denied` });
    await signInWithGoogle();
    expect(reportFailure).toHaveBeenCalledWith('auth', {});
  });

  it('reports a refused Apple token with its status and code only, and an Apple failure by its fixed code, never the token, nonce or error text', async () => {
    auth.signInWithIdToken.mockResolvedValue({ data: {}, error: new AuthApiError('apple-jwt raw-nonce', 400, 'bad_jwt') } as never);
    await signInWithApple();
    expect(reportFailure).toHaveBeenCalledWith('auth', { status: 400, code: 'bad_jwt' });
    apple.signInAsync.mockRejectedValue(appleError('ERR_REQUEST_FAILED'));
    await signInWithApple();
    expect(reportFailure).toHaveBeenLastCalledWith('auth', { code: 'ERR_REQUEST_FAILED' });
  });

  it('reports a failed account deletion with its status', async () => {
    invoke.mockResolvedValue({ data: null, error: new FunctionsHttpError(new Response(null, { status: 500 })) } as never);
    await deleteAccount();
    expect(reportFailure).toHaveBeenCalledWith('delete-account', { status: 500 });
  });

  it.each([500, 503, 522])('a server error (%s) is not a missing network: it is failed, and reported (A22)', async (status) => {
    auth.signInWithIdToken.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('down', status) } as never);
    await expect(signInWithApple()).resolves.toEqual({ ok: false, error: 'failed' });
    expect(reportFailure).toHaveBeenCalledTimes(1);
    expect(reportFailure).toHaveBeenCalledWith('auth', { status });
  });

  it('does not report no network or a closed browser', async () => {
    auth.signInWithOAuth.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('offline', 0) } as never);
    await signInWithGoogle();
    browser.mockResolvedValue({ type: 'cancel' } as WebBrowser.WebBrowserAuthSessionResult);
    auth.signInWithOAuth.mockResolvedValue({ data: { provider: 'google', url: GOOGLE_URL }, error: null } as never);
    await signInWithGoogle();
    apple.signInAsync.mockRejectedValue(appleError('ERR_REQUEST_CANCELED'));
    await signInWithApple();
    apple.signInAsync.mockResolvedValue({ identityToken: 'apple-jwt' } as never);
    auth.signInWithIdToken.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('offline', 0) } as never);
    await signInWithApple();
    invoke.mockResolvedValue({ data: null, error: new FunctionsFetchError('offline') } as never);
    await deleteAccount();
    expect(reportFailure).not.toHaveBeenCalled();
  });
});

describe('signOut', () => {
  it('forgets the session, then ends it on the server for this phone only, with its own token; a failure there is silent', async () => {
    jest.mocked(forgetSession).mockReturnValueOnce({ access_token: 't' } as never);
    jest.mocked(auth.admin.signOut).mockRejectedValueOnce(new Error('offline'));
    signOut();
    expect(auth.admin.signOut).toHaveBeenCalledWith('t', 'local');
  });
});

describe('leaveIfAccountGone (A68)', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const gone = { data: { user: null }, error: new AuthApiError('gone', 403, 'user_not_found') } as never;
  const stored = jest.mocked(storedSession);
  beforeEach(() => stored.mockReturnValue({ user: { id: 'u1' } } as never));
  afterAll(() => {
    stored.mockReturnValue(null as never);
    alert.mockRestore();
  });

  it('signs out and says why when Auth does not know the user any more', async () => {
    auth.getUser.mockResolvedValueOnce(gone);
    await leaveIfAccountGone();
    expect(forgetSession).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith('Tài khoản này không còn tồn tại, nên bạn đã được đăng xuất.');
  });

  it.each([
    ['the user exists', { data: { user: { id: 'u1' } }, error: null }],
    ['Auth cannot be reached', { data: { user: null }, error: new AuthRetryableFetchError('offline', 0) }],
    ['Auth is down', { data: { user: null }, error: new AuthRetryableFetchError('down', 503) }],
  ])('does nothing when %s', async (_name, answer) => {
    auth.getUser.mockResolvedValueOnce(answer as never);
    await leaveIfAccountGone();
    expect(forgetSession).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it('does nothing when the account changed while Auth was asked', async () => {
    auth.getUser.mockImplementationOnce(async () => {
      stored.mockReturnValue({ user: { id: 'u2' } } as never);
      return gone;
    });
    await leaveIfAccountGone();
    expect(forgetSession).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });
});

describe('deleteAccount', () => {
  it('calls delete-account, then signs out', async () => {
    invoke.mockResolvedValue({ data: null, error: null } as never);
    await expect(deleteAccount()).resolves.toEqual({ ok: true });
    expect(invoke).toHaveBeenCalledWith('delete-account', { method: 'POST' });
    // Local sign-out needs no network: the server already removed the user and their sessions (final review #2).
    expect(forgetSession).toHaveBeenCalledTimes(1);
  });

  it('forgets the anonymous install id after a deletion, and a throw there does not undo it', async () => {
    invoke.mockResolvedValue({ data: null, error: null } as never);
    await deleteAccount();
    expect(forgetInstall).toHaveBeenCalledTimes(1);
    jest.mocked(forgetInstall).mockImplementationOnce(() => {
      throw new Error('storage');
    });
    await expect(deleteAccount()).resolves.toEqual({ ok: true });
  });

  it('returns network and stays signed in when the server cannot be reached', async () => {
    invoke.mockResolvedValue({ data: null, error: new FunctionsFetchError('offline') } as never);
    await expect(deleteAccount()).resolves.toEqual({ ok: false, error: 'network' });
    expect(forgetSession).not.toHaveBeenCalled();
    expect(forgetInstall).not.toHaveBeenCalled();
  });

  it.each([
    ['only the answer was lost', new FunctionsFetchError('lost')],
    ['an earlier try deleted it', new FunctionsHttpError(new Response(null, { status: 401 }))],
  ])('the account is gone although the call failed (%s): signs out', async (_name, error) => {
    invoke.mockResolvedValue({ data: null, error } as never);
    auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: new AuthApiError('gone', 403, 'user_not_found') } as never);
    await expect(deleteAccount()).resolves.toEqual({ ok: true });
    expect(forgetSession).toHaveBeenCalledTimes(1);
    expect(forgetInstall).toHaveBeenCalledTimes(1);
  });

  it.each([500, 503])('returns failed and stays signed in when the server answers %i', async (status) => {
    invoke.mockResolvedValue({ data: null, error: new FunctionsHttpError(new Response(null, { status })) } as never);
    if (status === 503) auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: new AuthRetryableFetchError('sign-in is down', 503) } as never);
    await expect(deleteAccount()).resolves.toEqual({ ok: false, error: 'failed' });
    expect(forgetSession).not.toHaveBeenCalled();
    expect(forgetInstall).not.toHaveBeenCalled();
  });

  describe('of an account that signs in with Apple', () => {
    beforeEach(() => {
      jest.mocked(storedSession).mockReturnValue({ user: { id: 'u1', app_metadata: { providers: ['google', 'apple'] } } } as never);
      apple.signInAsync.mockResolvedValue({ authorizationCode: 'code-1' } as never);
      invoke.mockResolvedValue({ data: null, error: null } as never);
    });
    afterEach(() => jest.mocked(storedSession).mockReset());

    it('sends a fresh Apple code, so the server can revoke the token', async () => {
      await expect(deleteAccount()).resolves.toEqual({ ok: true });
      expect(invoke).toHaveBeenCalledWith('delete-account', { method: 'POST', body: { appleCode: 'code-1' } });
    });

    it('deletes nothing and stays signed in when the runner closes the Apple sheet', async () => {
      apple.signInAsync.mockRejectedValue(appleError('ERR_REQUEST_CANCELED'));
      await expect(deleteAccount()).resolves.toEqual({ ok: false, error: 'cancelled' });
      expect(invoke).not.toHaveBeenCalled();
      expect(forgetSession).not.toHaveBeenCalled();
    });

    it('deletes the account without a code when Apple fails, and reports it', async () => {
      apple.signInAsync.mockRejectedValue(appleError('ERR_REQUEST_FAILED'));
      await expect(deleteAccount()).resolves.toEqual({ ok: true });
      expect(invoke).toHaveBeenCalledWith('delete-account', { method: 'POST' });
      expect(reportFailure).toHaveBeenCalledWith('auth', { code: 'ERR_REQUEST_FAILED' });
    });
  });

  it('shows no Apple sheet to an account that signs in with Google only', async () => {
    jest.mocked(storedSession).mockReturnValueOnce({ user: { id: 'u1', app_metadata: { providers: ['google'] } } } as never);
    invoke.mockResolvedValue({ data: null, error: null } as never);
    await expect(deleteAccount()).resolves.toEqual({ ok: true });
    expect(apple.signInAsync).not.toHaveBeenCalled();
    expect(invoke).toHaveBeenCalledWith('delete-account', { method: 'POST' });
  });
});
