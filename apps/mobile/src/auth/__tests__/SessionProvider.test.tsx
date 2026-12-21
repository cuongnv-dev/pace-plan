import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { act, renderHook } from '@testing-library/react-native';

import { onSessionForgotten, storedSession, supabase } from '../supabase';
import { SessionProvider, useSession } from '../SessionProvider';

jest.mock('../supabase', () => ({
  supabase: { auth: { onAuthStateChange: jest.fn() } },
  storedSession: jest.fn(),
  onSessionForgotten: jest.fn(),
}));

const auth = jest.mocked(supabase.auth);
const stored = jest.mocked(storedSession);
const session = { access_token: 't', user: { id: 'u1' } } as Session;
let emit: (event: AuthChangeEvent, s: Session | null) => void = () => {};
const unsubscribe = jest.fn();
let forget: () => void = () => {};
const stopListening = jest.fn();

beforeEach(() => {
  unsubscribe.mockClear();
  stopListening.mockClear();
  jest.mocked(onSessionForgotten).mockImplementation((listener) => {
    forget = listener;
    return stopListening;
  });
  stored.mockReturnValue(null);
  auth.onAuthStateChange.mockImplementation((cb) => {
    emit = cb as typeof emit;
    return { data: { subscription: { id: 's', callback: cb, unsubscribe } } } as never;
  });
});

describe('useSession', () => {
  it('has the stored session from the first render, without waiting for auth', async () => {
    stored.mockReturnValue(session);
    const { result } = await renderHook(() => useSession(), { wrapper: SessionProvider });
    expect(result.current).toEqual({ session });
  });

  it('stays signed in when auth cannot refresh the token offline: INITIAL_SESSION is null but the session is still stored', async () => {
    stored.mockReturnValue(session);
    const { result } = await renderHook(() => useSession(), { wrapper: SessionProvider });
    await act(async () => emit('INITIAL_SESSION', null));
    expect(result.current).toEqual({ session });
  });

  it('is signed out when auth removed the stored session before the first event', async () => {
    stored.mockReturnValueOnce(session); // at mount; gone when INITIAL_SESSION comes
    const { result } = await renderHook(() => useSession(), { wrapper: SessionProvider });
    await act(async () => emit('INITIAL_SESSION', null));
    expect(result.current).toEqual({ session: null });
  });

  it('follows auth changes: a sign-in, then signed out clears the session', async () => {
    const { result } = await renderHook(() => useSession(), { wrapper: SessionProvider });
    expect(result.current).toEqual({ session: null });
    await act(async () => emit('SIGNED_IN', session));
    expect(result.current).toEqual({ session });
    stored.mockReturnValue(session); // SIGNED_OUT wins over anything left in storage
    await act(async () => emit('SIGNED_OUT', null));
    expect(result.current).toEqual({ session: null });
  });

  it('is signed out as soon as the session is forgotten, without an auth event, and the late first event changes nothing (A30)', async () => {
    stored.mockReturnValue(session);
    const { result } = await renderHook(() => useSession(), { wrapper: SessionProvider });
    stored.mockReturnValue(null);
    await act(async () => forget());
    expect(result.current).toEqual({ session: null });
    await act(async () => emit('INITIAL_SESSION', null));
    expect(result.current).toEqual({ session: null });
  });

  it('stops listening on unmount', async () => {
    const { unmount } = await renderHook(() => useSession(), { wrapper: SessionProvider });
    await act(async () => unmount());
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(stopListening).toHaveBeenCalledTimes(1);
  });
});
