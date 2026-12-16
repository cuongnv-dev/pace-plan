import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { renderRouter, screen } from 'expo-router/testing-library';

import { supabase } from '@/auth/supabase';

// The real src/app routes with the supabase mock: the session decides which routes exist (D4b).
const APP_DIR = './src/app'; // relative to the app root, where jest runs
const auth = jest.mocked(supabase.auth);

function signedIn(session: Session | null) {
  auth.onAuthStateChange.mockImplementation((cb) => {
    (cb as (e: AuthChangeEvent, s: Session | null) => void)('INITIAL_SESSION', session);
    return { data: { subscription: { unsubscribe: jest.fn() } } } as never;
  });
}

describe('routes', () => {
  it.each(['/today', '/create-plan', '/create-plan/profile', '/create-plan/plans'])('signed out, %s lands on the Pace calculator (Review Focus 5)', async (url) => {
    signedIn(null);
    await renderRouter(APP_DIR, { initialUrl: url });
    expect(await screen.findByRole('header', { name: 'Pace' })).toBeOnTheScreen();
    expect(screen.queryByText('Hôm nay')).toBeNull();
  });

  it('signed in, / shows the three tabs', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    await renderRouter(APP_DIR, { initialUrl: '/' });
    for (const label of ['Hôm nay', 'Giáo án', 'Pace']) expect(await screen.findAllByText(label)).not.toHaveLength(0);
  });

  it('signed in, the app opens on Today (D4b)', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    await renderRouter(APP_DIR, { initialUrl: '/' });
    await screen.findAllByText('Hôm nay');
    expect(screen).toHavePathname('/today');
  });
});
