import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { generatePlan, type PlanInput } from '@paceplan/core';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { fakeQuery } from '@/auth/__mocks__/supabase';
import { deleteAccount, signInWithGoogle } from '@/auth/auth';
import { supabase } from '@/auth/supabase';
import { PAGES, type PageName } from '@/content/pages';
import { setPendingResult } from '@/data/pendingResult';
import { getPlanDraft, patchPlanDraft } from '@/data/planDraft';
import { toPlanRows } from '@/data/planRows.logic';
import { formatDate } from '@/i18n/formatDate';
import { toIsoDate } from '@/i18n/isoDate';
import { checkPlan } from '@/screens/plan-generating/generating.logic';

jest.mock('@/auth/auth', () => ({ ...jest.requireActual('@/auth/auth'), signInWithGoogle: jest.fn(), deleteAccount: jest.fn() }));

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
  currentKmPerWeek: 40, longestRunKm: 15, vdot: 50,
};

describe('routes', () => {
  it.each(['/today', '/create-plan', '/create-plan/profile', '/create-plan/plans', '/create-plan/generating', '/create-plan/review', '/session/2027-01-03', '/run/x', '/new-result', '/profile', '/personal-info', '/delete-account', '/apple-health'])('signed out, %s lands on the Pace calculator (Review Focus 5)', async (url) => {
    signedIn(null);
    await renderRouter(APP_DIR, { initialUrl: url });
    expect(await screen.findByRole('header', { name: 'Pace' })).toBeOnTheScreen();
    expect(screen.queryByText('Hôm nay')).toBeNull();
  });

  it.each([
    ['signed out', null, 'Pace'],
    ['signed in', { access_token: 't', user: { id: 'u1' } } as Session, 'Hôm nay'],
  ])('%s, an unknown link says so, and "Đóng" opens the app (A83)', async (_name, session, home) => {
    signedIn(session);
    await renderRouter(APP_DIR, { initialUrl: '/nothing/here' });
    expect(await screen.findByRole('header', { name: 'Không tìm thấy trang' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    expect(await screen.findByRole('header', { name: home })).toBeOnTheScreen();
  });

  it('signed in, / shows the four tabs', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    await renderRouter(APP_DIR, { initialUrl: '/' });
    for (const label of ['Hôm nay', 'Giáo án', 'Pace', 'Hồ sơ']) expect(await screen.findAllByText(label)).not.toHaveLength(0);
  });

  it('signed in, the app opens on Today (D4b)', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    await renderRouter(APP_DIR, { initialUrl: '/' });
    await screen.findAllByText('Hôm nay');
    expect(screen).toHavePathname('/today');
  });

  it('signing in to create a plan opens create-plan on top of Today, so there is a way out', async () => {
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
    await act(async () => router.navigate('/sign-in?next=create-plan'));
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

  describe.each([
    ['create-plan', '/today', async () => fireEvent.press((await screen.findAllByRole('button', { name: 'Tạo giáo án' }))[0])], // Today's; the hidden Plan tab has one too
    ['new-result', '/pace', () => act(async () => router.navigate('/new-result'))],
  ] as const)('/%s', (name, home, open) => {
    beforeEach(() => {
      signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
      const history = [{ id: 1, vdot: 45, applied_at: '2026-01-05T08:00:00Z', results: null }];
      jest.mocked(supabase.from).mockImplementation(((table: string) => fakeQuery({ data: table === 'vdot_history' ? history : null })) as never);
    });
    afterEach(() => void jest.mocked(supabase.from).mockImplementation((() => fakeQuery({})) as never));

    it('opened from Today has no "Đóng": the screen below is the way back', async () => {
      await renderRouter(APP_DIR, { initialUrl: '/today' });
      await open();
      expect(screen).toHavePathname(`/${name}`);
      expect(screen.queryByRole('button', { name: 'Đóng' })).toBeNull();
      await act(async () => router.back());
      expect(screen).toHavePathname('/today');
      expect(router.canDismiss()).toBe(false);
    });

    it('opened from a link has "Đóng", which leads to one set of tabs (A82)', async () => {
      await renderRouter(APP_DIR, { initialUrl: `/${name}` });
      await fireEvent.press(await screen.findByRole('button', { name: 'Đóng' }));
      expect(screen).toHavePathname(home);
      expect(router.canDismiss()).toBe(false);
    });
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
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu giáo án' }));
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
      planned_sessions: p_sessions.map((s) => ({ ...s, plans: { today: '2000-01-01' } })), // no race of an earlier plan: this stand-in does not filter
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

  it('/new-result without a VDOT goes to the Pace calculator', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    await renderRouter(APP_DIR, { initialUrl: '/new-result' });
    expect(await screen.findByRole('button', { name: 'Tính' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/pace');
    expect(router.canDismiss()).toBe(false);
  });

  it('updating the VDOT returns to the Pace tab with nothing stacked above it', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    const history = [{ id: 1, vdot: 45, applied_at: '2026-01-05T08:00:00Z', results: null }];
    const tables: Record<string, unknown> = { vdot_history: history, results: { id: 7, vdot_history: [] } };
    jest.mocked(supabase.from).mockImplementation(((table: string) => fakeQuery({ data: tables[table] ?? null })) as never);
    await renderRouter(APP_DIR, { initialUrl: '/today' });
    await act(async () => router.navigate('/pace'));
    const open = await screen.findByRole('button', { name: 'Nhập kết quả mới' });
    await fireEvent.press(open);
    await fireEvent.press(open);
    expect(screen).toHavePathname('/new-result');
    await fireEvent.changeText(screen.getByLabelText('Thời gian'), '20:49');
    await fireEvent.press(screen.getByRole('button', { name: 'Tính' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cập nhật VDOT' }));
    await act(async () => {});
    expect(screen).toHavePathname('/pace');
    expect(router.canDismiss()).toBe(false);
    jest.mocked(supabase.from).mockImplementation((() => fakeQuery({})) as never);
  });

  it('signing out from Profile lands on the signed-out calculator, with no way back', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    await renderRouter(APP_DIR, { initialUrl: '/profile' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Đăng xuất' }));
    await act(async () => {});
    expect(screen).toHavePathname('/');
    expect(screen.getByRole('header', { name: 'Pace' })).toBeOnTheScreen();
    expect(screen.queryByText('Hồ sơ')).toBeNull();
    expect(router.canGoBack()).toBe(false);
  });

  it('deleting the account lands on the signed-out calculator, with no way back', async () => {
    let emit: (e: AuthChangeEvent, s: Session | null) => void = () => {};
    auth.onAuthStateChange.mockImplementation((cb) => {
      emit = cb as typeof emit;
      emit('INITIAL_SESSION', { access_token: 't', user: { id: 'u1' } } as Session);
      return { data: { subscription: { unsubscribe: jest.fn() } } } as never;
    });
    jest.mocked(deleteAccount).mockImplementation(async () => {
      emit('SIGNED_OUT', null);
      return { ok: true };
    });
    await renderRouter(APP_DIR, { initialUrl: '/profile' });
    const row = await screen.findByRole('button', { name: 'Xóa tài khoản' });
    await fireEvent.press(row);
    await fireEvent.press(row);
    expect(screen).toHavePathname('/delete-account');
    await fireEvent.press(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }));
    await act(async () => {});
    expect(deleteAccount).toHaveBeenCalledTimes(1);
    expect(screen).toHavePathname('/');
    expect(screen.getByRole('header', { name: 'Pace' })).toBeOnTheScreen();
    expect(router.canGoBack()).toBe(false);
  });

  it('personal info saves and goes back to Profile, opened once by a double tap', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    await renderRouter(APP_DIR, { initialUrl: '/profile' });
    const card = await screen.findByRole('button', { name: 'Thêm thông tin cá nhân' });
    await fireEvent.press(card);
    await fireEvent.press(card);
    expect(screen).toHavePathname('/personal-info');
    await fireEvent.changeText(screen.getByLabelText('Tên'), 'Minh');
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu' }));
    await act(async () => {});
    expect(screen).toHavePathname('/profile');
    expect(router.canDismiss()).toBe(false);
  });

  it('Apple Health, opened once by a double tap, goes back to Profile after the question of iOS', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    await renderRouter(APP_DIR, { initialUrl: '/profile' });
    const row = await screen.findByRole('button', { name: /Apple Health/ });
    await fireEvent.press(row);
    await fireEvent.press(row);
    expect(screen).toHavePathname('/apple-health');
    await fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Đóng' }));
    expect(screen).toHavePathname('/profile');
    expect(router.canDismiss()).toBe(false);
  });

  it('a link to personal info opens Profile: the data is not there yet', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    await renderRouter(APP_DIR, { initialUrl: '/personal-info' });
    expect(await screen.findByRole('button', { name: 'Thêm thông tin cá nhân' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/profile');
  });

  describe.each([
    ['signed out', null, '/'],
    ['signed in', { access_token: 't', user: { id: 'u1' } } as Session, '/today'],
  ])('reading pages, %s', (_, session, home) => {
    it.each(Object.keys(PAGES) as PageName[])('/page/%s opens from a link, and closing it goes home', async (name) => {
      signedIn(session);
      await renderRouter(APP_DIR, { initialUrl: `/page/${name}` });
      expect(await screen.findByRole('header', { name: PAGES[name].title })).toBeOnTheScreen();
      expect(screen.getByText(PAGES[name].sections[0].body)).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
      expect(screen).toHavePathname(home);
      expect(router.canGoBack()).toBe(false);
    });
  });

  it('a page opened from about by a double tap closes back to about, then to the calculator', async () => {
    signedIn(null);
    await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Giới thiệu' }));
    const terms = screen.getByRole('button', { name: 'Điều khoản sử dụng' });
    await fireEvent.press(terms);
    await fireEvent.press(terms);
    expect(screen).toHavePathname('/page/terms');
    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen).toHavePathname('/page/about');
    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen).toHavePathname('/');
  });

  it('reading the terms from sign-in comes back to sign-in, and signing in still opens Today', async () => {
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
    await renderRouter(APP_DIR, { initialUrl: '/' });
    await act(async () => router.navigate('/sign-in'));
    await fireEvent.press(await screen.findByRole('link', { name: 'Điều khoản sử dụng' }));
    expect(screen).toHavePathname('/page/terms');
    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen).toHavePathname('/sign-in');
    await fireEvent.press(screen.getByRole('button', { name: /Google/ }));
    await act(async () => {});
    expect(screen).toHavePathname('/today');
    expect(router.canGoBack()).toBe(false);
  });

  it('reading the health note from the plan review keeps the box ticked', async () => {
    signedIn({ access_token: 't', user: { id: 'u1' } } as Session);
    await renderRouter(APP_DIR, { initialUrl: '/today' });
    patchPlanDraft({ input, checked: checkPlan(input), firstResult: null });
    await act(async () => router.push('/create-plan/review'));
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu ý sức khỏe' }));
    expect(screen).toHavePathname('/page/health');
    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen).toHavePathname('/create-plan/review');
    expect(screen.getByRole('checkbox')).toBeChecked();
  });
});
