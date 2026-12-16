import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { generatePlan, type PlanInput } from '@paceplan/core';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { fakeQuery } from '@/auth/__mocks__/supabase';
import { signInWithGoogle } from '@/auth/auth';
import { supabase } from '@/auth/supabase';
import { toIsoDate } from '@/components';
import { setPendingResult } from '@/data/pendingResult';
import { getPlanDraft, patchPlanDraft } from '@/data/planDraft';
import { toPlanRows } from '@/data/planRows.logic';
import { formatDate } from '@/i18n/formatDate';
import { checkPlan } from '@/screens/plan-generating/generating.logic';

jest.mock('@/auth/auth', () => ({ ...jest.requireActual('@/auth/auth'), signInWithGoogle: jest.fn() }));

// The real src/app routes with the supabase mock: the session decides which routes exist (D4b).
const APP_DIR = './src/app'; // relative to the app root, where jest runs
const auth = jest.mocked(supabase.auth);

function signedIn(session: Session | null) {
  auth.onAuthStateChange.mockImplementation((cb) => {
    (cb as (e: AuthChangeEvent, s: Session | null) => void)('INITIAL_SESSION', session);
    return { data: { subscription: { unsubscribe: jest.fn() } } } as never;
  });
}

const raceDate = new Date();
raceDate.setDate(raceDate.getDate() + 126);
const input: PlanInput = {
  goal: 'HM', today: toIsoDate(new Date()), raceDate: toIsoDate(raceDate), goalTimeS: 6300, runsPerWeek: 4, longRunDay: 6,
  currentKmPerWeek: 40, longestRunKm: 15, canRun5k: true, vdot: 50,
};

describe('routes', () => {
  it.each(['/today', '/create-plan', '/create-plan/profile', '/create-plan/plans', '/create-plan/generating', '/create-plan/review', '/session/2027-01-03'])('signed out, %s lands on the Pace calculator (Review Focus 5)', async (url) => {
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

  it('signing in with a pace result opens create-plan on top of Today, so there is a way out', async () => {
    let emit: (e: AuthChangeEvent, s: Session | null) => void = () => {};
    auth.onAuthStateChange.mockImplementation((cb) => {
      emit = cb as typeof emit;
      emit('INITIAL_SESSION', null);
      return { data: { subscription: { unsubscribe: jest.fn() } } } as never;
    });
    jest.mocked(signInWithGoogle).mockImplementation(async () => {
      emit('SIGNED_IN', { access_token: 't', user: { id: 'u1' } } as Session);
      return { ok: true };
    });
    await renderRouter(APP_DIR, { initialUrl: '/pace' });
    setPendingResult({ distanceM: 5000, durationS: 1200, date: toIsoDate(new Date()) });
    await act(async () => router.navigate('/sign-in'));
    await fireEvent.press(await screen.findByRole('button', { name: /Google/ }));
    await act(async () => {});
    expect(screen).toHavePathname('/create-plan');
    expect(router.canGoBack()).toBe(true);
    await act(async () => router.back());
    expect(screen).toHavePathname('/today');
    setPendingResult(null);
  });

  it('with no pace yet, "Về Pace" goes back to the Pace tab, with no second set of tabs', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    await renderRouter(APP_DIR, { initialUrl: '/today' });
    await act(async () => router.navigate('/create-plan'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Về Pace' }));
    expect(screen).toHavePathname('/pace');
    expect(router.canDismiss()).toBe(false);
  });

  it('saving a plan lands on Today, and swiping back cannot reopen the form', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    jest.mocked(supabase.rpc).mockReturnValue(fakeQuery({ data: 99 }) as never);
    await renderRouter(APP_DIR, { initialUrl: '/today' });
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

  it('a double tap on a day of the plan opens its session once; closing it goes back to the plan', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    const { p_weeks, p_sessions, p_peak_km, p_max_long_run_km } = toPlanRows(generatePlan(input));
    const tables: Record<string, unknown> = {
      plans: { id: 1, input, weeks: p_weeks, peak_km: p_peak_km, max_long_run_km: p_max_long_run_km },
      planned_sessions: p_sessions,
    };
    jest.mocked(supabase.from).mockImplementation(((table: string) => fakeQuery({ data: tables[table] ?? null })) as never);
    await renderRouter(APP_DIR, { initialUrl: '/plan' });
    const { session_date: date } = p_sessions[5];
    const day = await screen.findByRole('button', { name: new RegExp(`${formatDate(date)}, `) });
    await fireEvent.press(day);
    await fireEvent.press(day);
    expect(screen).toHavePathname(`/session/${date}`);
    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen).toHavePathname('/plan');
    jest.mocked(supabase.from).mockImplementation((() => fakeQuery({})) as never);
  });
});
