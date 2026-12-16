import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import type { PlanInput } from '@paceplan/core';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { fakeQuery } from '@/auth/__mocks__/supabase';
import { supabase } from '@/auth/supabase';
import { toIsoDate } from '@/components';
import { getPlanDraft, patchPlanDraft } from '@/data/planDraft';
import { checkPlan } from '@/screens/plan-generating/generating.logic';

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
  it.each(['/today', '/create-plan', '/create-plan/profile', '/create-plan/plans', '/create-plan/generating', '/create-plan/review'])('signed out, %s lands on the Pace calculator (Review Focus 5)', async (url) => {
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

  it('saving a plan lands on Today, and swiping back cannot reopen the form', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    jest.mocked(supabase.rpc).mockReturnValue(fakeQuery({ data: 99 }) as never);
    await renderRouter(APP_DIR, { initialUrl: '/today' });
    const raceDate = new Date();
    raceDate.setDate(raceDate.getDate() + 126);
    const input: PlanInput = {
      goal: 'HM', today: toIsoDate(new Date()), raceDate: toIsoDate(raceDate), goalTimeS: 6300, runsPerWeek: 4, longRunDay: 6,
      currentKmPerWeek: 40, longestRunKm: 15, canRun5k: true, vdot: 50,
    };
    patchPlanDraft({ input, checked: checkPlan(input), firstResult: null });
    await act(async () => router.push('/create-plan'));
    await act(async () => router.push('/create-plan/review'));
    expect(screen).toHavePathname('/create-plan/review');
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByRole('button', { name: 'Tạo giáo án' }));
    await act(async () => {});
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
    expect(screen).toHavePathname('/today');
    expect(router.canGoBack()).toBe(false);
    expect(getPlanDraft()).toEqual({});
  });
});
