import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { act, renderHook } from '@testing-library/react-native';

import { supabase } from '../supabase';
import { SessionProvider, useSession } from '../SessionProvider';

jest.mock('../supabase', () => ({
  supabase: { auth: { getSession: jest.fn(), onAuthStateChange: jest.fn() } },
}));

const auth = jest.mocked(supabase.auth);
const session = { access_token: 't', user: { id: 'u1' } } as Session;
let emit: (event: AuthChangeEvent, s: Session | null) => void = () => {};
const unsubscribe = jest.fn();

beforeEach(() => {
  unsubscribe.mockClear();
  auth.onAuthStateChange.mockImplementation((cb) => {
    emit = cb as typeof emit;
    return { data: { subscription: { id: 's', callback: cb, unsubscribe } } } as never;
  });
});

describe('useSession', () => {
  it('is loading until the stored session is read, then returns it', async () => {
    let resolve: (v: unknown) => void = () => {};
    auth.getSession.mockReturnValue(new Promise((r) => (resolve = r)) as never);
    const { result } = await renderHook(() => useSession(), { wrapper: SessionProvider });
    expect(result.current).toEqual({ session: null, loading: true });
    await act(async () => resolve({ data: { session }, error: null }));
    expect(result.current).toEqual({ session, loading: false });
  });

  it('follows auth changes: signed out clears the session', async () => {
    auth.getSession.mockResolvedValue({ data: { session }, error: null } as never);
    const { result } = await renderHook(() => useSession(), { wrapper: SessionProvider });
    await act(async () => emit('SIGNED_OUT', null));
    expect(result.current).toEqual({ session: null, loading: false });
  });

  it('stops listening on unmount', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null } as never);
    const { unmount } = await renderHook(() => useSession(), { wrapper: SessionProvider });
    await act(async () => unmount());
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
