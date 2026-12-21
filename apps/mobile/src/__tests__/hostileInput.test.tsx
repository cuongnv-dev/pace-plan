import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { fakeQuery } from '@/auth/__mocks__/supabase';
import { supabase } from '@/auth/supabase';
import { setPendingResult } from '@/data/pendingResult';
import { clearPlanDraft, getPlanDraft, patchPlanDraft } from '@/data/planDraft';
import { planData } from '@/data/testData';
import i18n from '@/i18n';
import { toIsoDate } from '@/i18n/isoDate';
import { spokenText } from '@/i18n/spoken.logic';
import CreatePlanScreen from '@/screens/create-plan/CreatePlanScreen';
import NewResultScreen from '@/screens/new-result/NewResultScreen';
import PaceScreen from '@/screens/pace/PaceScreen';
import PersonalInfoScreen from '@/screens/personal-info/PersonalInfoScreen';
import PlanGeneratingScreen from '@/screens/plan-generating/PlanGeneratingScreen';
import PlanReviewScreen from '@/screens/plan-review/PlanReviewScreen';
import RunnerProfileScreen from '@/screens/runner-profile/RunnerProfileScreen';

// The real forms, hooks and data layer; only the Supabase client, the router and the loaded data are stand-ins, so
// what a form accepts is checked down to the row it would write.
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
const mockRouter = { navigate: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), dismissAll: jest.fn(), canDismiss: () => true, back: jest.fn(), canGoBack: () => true };
let mockParams: Record<string, unknown> = {};
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useCanGoBack: () => true, useLocalSearchParams: () => mockParams, useFocusEffect: () => {}, Stack: { Screen: () => null } }));
const mockSession = { user: { id: 'u1' } };
jest.mock('@/auth/SessionProvider', () => ({ useSession: () => ({ session: mockSession }) }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));
jest.mock('@/monitoring/analytics', () => ({ track: jest.fn() }));

const NOW = new Date(2026, 11, 21, 10, 0);
const day = (offset: number) => new Date(2026, 11, 21 + offset, 10, 0);
const db = jest.mocked(supabase);

/** Every write the app sent: [table or function, row]. */
let writes: [string, Record<string, unknown>][];

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  jest.clearAllMocks();
  clearPlanDraft();
  setPendingResult(null);
  mockParams = {};
  mockPlanData = { status: 'ready', data: planData({ vdot: 50 }), reload: jest.fn(async () => {}) };
  writes = [];
  db.from.mockImplementation(((table: string) => {
    let id: object | null = null;
    const query = fakeQuery({}) as unknown as Record<string, (row: Record<string, unknown>) => unknown>;
    for (const m of ['insert', 'upsert', 'update']) {
      const record = query[m];
      query[m] = (row) => {
        writes.push([table, row]);
        id = { id: 1 };
        return record(row);
      };
    }
    query.then = ((resolve: (v: unknown) => unknown) => Promise.resolve({ data: id, error: null, status: 200 }).then(resolve)) as never;
    return query;
  }) as never);
  db.rpc.mockImplementation(((name: string, args: Record<string, unknown>) => {
    writes.push([name, args]);
    return fakeQuery({ data: 99 });
  }) as never);
});
afterEach(() => jest.useRealTimers());

// ---- what the screen shows ----
const field = (label: string) => screen.getByLabelText(new RegExp(`^${label.replace(/[()]/g, '\\$&')}(,|$)`));
const pause = () => act(() => jest.advanceTimersByTime(1000)); // the typing pause that brings errors out
/** Types, checks the screen while the text is still being typed, then lets the pause end. */
const type = async (label: string, text: string) => {
  await fireEvent.changeText(field(label), text);
  noGarbage();
  await pause();
  noGarbage();
};
const SPOKEN: Record<string, string> = { HM: 'Half marathon', FM: 'Marathon' }; // the chips are found by what VoiceOver says
const choose = (group: string, option: string) => fireEvent.press(within(screen.getByLabelText(group)).getByRole('radio', { name: SPOKEN[option] ?? option }));
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.press(button(name));
const pick = (testID: string, date: Date) => fireEvent(screen.getByTestId(testID), 'dateChange', { nativeEvent: { date: date.toISOString() } });

type Node = { props?: Record<string, unknown>; children?: (Node | string)[] | null } | string | null;
const texts = (n: Node | Node[]): string[] =>
  n === null ? [] : typeof n === 'string' ? [n] : Array.isArray(n) ? n.flatMap(texts) : (n.children ?? []).flatMap(texts);
const noGarbage = () => {
  const bad = texts(screen.toJSON() as Node).filter((s) => /undefined|NaN|Infinity|\{\{|\[object/.test(s));
  expect(bad).toEqual([]);
};
/** The error a field shows; its label (what VoiceOver says) has the same in words. Null when there is none. */
const errorOf = (label: string): string | null => {
  const spoken = String(field(label).props.accessibilityLabel);
  if (spoken === label) return null;
  const said = spoken.slice(label.length + 2);
  const [text] = texts(screen.toJSON() as Node).filter((s) => spokenText(s, i18n.t) === said);
  expect(screen.getByText(text)).toBeOnTheScreen();
  return text;
};

// ---- what the database takes (supabase/migrations) ----
const KINDS = ['easy', 'long', 'quality', 'test', 'race'];
const isInt = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
const isIsoDay = (d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d).toISOString().startsWith(d);
const oneDecimal = (n: unknown) => typeof n === 'number' && Math.round(n * 10) / 10 === n; // numeric(4,1) rounds the rest away
/** NaN and Infinity turn into null in JSON; a lone half of an emoji and NUL are refused by Postgres. */
const badJson = (v: unknown): boolean =>
  typeof v === 'number' ? !Number.isFinite(v)
  : typeof v === 'string' ? !v.isWellFormed() || v.includes('\u0000')
  : v !== null && typeof v === 'object' ? Object.values(v).some(badJson)
  : false;

const COLUMNS: Record<string, Record<string, (v: never) => boolean>> = {
  profiles: {
    user_id: (v) => v === 'u1',
    display_name: (v: string | null) => v === null || [...v].length <= 100,
    birth_year: (v) => v === null || isInt(v, 1900, 2100),
    sex: (v) => v === null || ['male', 'female'].includes(v),
    weight_kg: (v: number | null) => v === null || (oneDecimal(v) && v > 0 && v < 1000),
    height_cm: (v) => v === null || isInt(v, 1, 300),
  },
  results: {
    user_id: (v) => v === 'u1',
    distance_m: (v: number) => v > 0,
    duration_s: (v) => isInt(v, 1, 2 ** 31 - 1),
    result_date: isIsoDay,
    source: (v) => ['pace', 'test_log'].includes(v),
    bad_conditions: (v) => typeof v === 'boolean',
  },
  vdot_history: { user_id: (v) => v === 'u1', vdot: (v: number) => oneDecimal(v) && v > 0 && v < 1000, result_id: (v) => isInt(v, 1, Infinity), applied_on: isIsoDay },
  create_plan: {
    p_input: (v) => typeof v === 'object',
    p_weeks: (v: unknown[]) => v.length > 0,
    p_sessions: (v: { week_index: number; session_date: string; kind: string; steps: unknown[] }[]) =>
      v.length > 0 && v.length <= 400 && new Set(v.map((s) => s.session_date)).size === v.length &&
      v.every((s) => isInt(s.week_index, 0, 2 ** 31 - 1) && isIsoDay(s.session_date) && KINDS.includes(s.kind) && s.steps.length > 0),
    p_peak_km: (v: number) => v >= 0,
    p_max_long_run_km: (v: number) => v >= 0,
    p_disclaimer_accepted: (v) => v === true,
  },
};
/** Each write names only known columns, and every value passes its type and check. */
const databaseTakes = () => {
  expect(writes.length).toBeGreaterThan(0);
  for (const [table, row] of writes) {
    const refused = Object.entries(row).filter(([key, v]) => !COLUMNS[table]?.[key]?.(v as never) || badJson(v)).map(([key]) => `${table}.${key}`);
    expect(refused).toEqual([]);
  }
  const plan = writes.find(([name]) => name === 'create_plan')?.[1];
  // jsonb as text puts a space after each ":" and ",", so it is a little longer than JSON.stringify.
  if (plan) expect(JSON.stringify([plan.p_input, plan.p_weeks, plan.p_sessions]).replace(/[:,]/g, '$& ').length).toBeLessThanOrEqual(200000);
};
const written = (table: string) => writes.filter(([name]) => name === table).map(([, row]) => row);

// ---- the values of the test plan ----
const LONG_TEXT = 'a'.repeat(10_000);
const LONG_DIGITS = '1'.repeat(10_000);
const VALUES = ['', '   ', '0', '-5', '1e9', '1000000000', '٣٠', '21,0975', '21.0975', '21,,5', '1 giờ 45', LONG_TEXT, LONG_DIGITS, '😀', '62,55', '0000'] as const;
type Value = (typeof VALUES)[number];
/** For each value: the error shown (a string), or null when the field takes it (or is empty). */
type Expected = Record<Value, string | null>;
const title = (v: string) => (v.length > 20 ? `${v.slice(0, 3)}… (${v.length})` : JSON.stringify(v));

const TIME = 'Thời gian';
const TIME_SYNTAX = 'Nhập đủ phút và giây (giây dưới 60), ví dụ 2530 thành 25:30'; // 62:55 is a time: only the seconds have a limit
const LONG_TIME_SYNTAX = 'Nhập đủ giờ, phút và giây (phút và giây dưới 60), ví dụ 14500 thành 1:45:00';
const TIME_RANGE = 'Thời gian phải từ 3:30 đến 6:00:00. Từ 1 giờ trở lên, gõ cả giờ, ví dụ 14500 thành 1:45:00';
const TOO_SLOW = 'PacePlan chưa hỗ trợ thành tích này. Nếu cự ly và thời gian đã đúng, hãy thử lại khi có kết quả nhanh hơn.';
const TOO_FAST = 'PacePlan chưa hỗ trợ thành tích này. Hãy kiểm tra lại cự ly và thời gian.';
/** Typed into a time field: the text it keeps and the error. `range` is the text for a time out of bounds, `syntax` for missing digits, `longSyntax` with hours. */
const timeCases = (range: string, syntax: string, longSyntax = syntax): [Value, string, string | null][] => [
  ['', '', null],
  ['   ', '', null],
  ['0', '0', syntax],
  ['-5', '5', syntax],
  ['1e9', '19', syntax],
  ['1000000000', '10:00:00', range],
  ['٣٠', '', null],
  ['21,0975', '21:09:75', longSyntax],
  ['21.0975', '21:09:75', longSyntax],
  ['21,,5', '2:15', range],
  ['1 giờ 45', '1:45', range],
  [LONG_TEXT, '', null],
  [LONG_DIGITS, '11:11:11', range],
  ['😀', '', null],
  ['62,55', '62:55', null],
  ['0000', '00:00', range],
];

const KM_SYNTAX = 'Nhập số km, ví dụ 21,1';
const KM_RANGE = 'Quãng đường phải từ 1,5 km đến 42,195 km';
const CUSTOM_KM: Expected = {
  '': null, '   ': KM_SYNTAX, '0': KM_RANGE, '-5': KM_SYNTAX, '1e9': KM_SYNTAX, '1000000000': KM_RANGE, '٣٠': KM_SYNTAX, '21,0975': null, '21.0975': null,
  '21,,5': KM_SYNTAX, '1 giờ 45': KM_SYNTAX, [LONG_TEXT]: KM_SYNTAX, [LONG_DIGITS]: KM_RANGE, '😀': KM_SYNTAX, '62,55': KM_RANGE, '0000': KM_RANGE,
} as Expected;

describe.each([
  ['Pace', PaceScreen],
  ['new result', NewResultScreen],
])('ResultForm on the %s screen', (name, Screen) => {
  const KM = 'Quãng đường (km)';
  beforeEach(() => {
    const result = { id: 1, distanceM: 5000, durationS: 1196, date: toIsoDate(day(-100)), badConditions: false };
    mockPlanData.data = planData({ vdot: 50, vdotHistory: [{ id: 1, vdot: 50, appliedOn: toIsoDate(day(-100)), result }] });
  });

  it.each([
    ['2575', '25:75', TIME_SYNTAX],
    ['17500', '1:75:00', LONG_TIME_SYNTAX],
  ])('time %s has all its digits, but is no time', async (value, kept, error) => {
    await render(<Screen />);
    await type(TIME, value);
    expect(field(TIME).props.value).toBe(kept);
    expect(errorOf(TIME)).toBe(error);
  });

  it.each(timeCases(TIME_RANGE, TIME_SYNTAX, LONG_TIME_SYNTAX).map((c) => [title(c[0]), ...c] as const))('time %s', async (_, value, kept, error) => {
    await render(<Screen />);
    await choose('Cự ly', '10K');
    await type(TIME, value);
    expect(field(TIME).props.value).toBe(kept);
    expect(errorOf(TIME)).toBe(error);
    if (value === '62,55') expect(button('Tính')).toBeEnabled();
    else expect(button('Tính')).toBeDisabled();
  });

  it.each(VALUES.map((v) => [title(v), v] as const))('custom km %s', async (_, value) => {
    await render(<Screen />);
    await choose('Cự ly', 'Khác');
    await type(TIME, '14500');
    await type(KM, value);
    expect(errorOf(KM)).toBe(CUSTOM_KM[value]);
    if (value !== '21,0975' && value !== '21.0975') return expect(button('Tính')).toBeDisabled();
    await press('Tính');
    noGarbage();
    expect(screen.getAllByText(/\/km/).length).toBeGreaterThan(0);
  });

  // [distance chip or km, time typed, the error of the km, the time or the whole result]
  it.each([
    ['1,499', '600', KM_RANGE, null, null],
    ['1,5', '600', null, null, null],
    ['1.4999999', '600', null, null, null], // to the millimetre it is 1,5 km
    ['42,195', '40000', null, null, null],
    ['42,196', '40000', KM_RANGE, null, null],
    ['1,5', '329', null, TIME_RANGE, null],
    ['1,5', '330', null, null, null],
    ['FM', '60000', null, null, TOO_SLOW], // the time is in range, its VDOT of 22,7 is not
    ['FM', '60001', null, TIME_RANGE, null],
    // VDOT 30,0 and 85,0 as shown: the last whole second on each side.
    ['5K', '3043', null, null, null],
    ['5K', '3044', null, null, TOO_SLOW],
    ['5K', '1236', null, null, TOO_FAST],
    ['5K', '1237', null, null, null],
    ['10K', '10354', null, null, null],
    ['10K', '10355', null, null, TOO_SLOW],
    ['10K', '2618', null, null, TOO_FAST],
    ['10K', '2619', null, null, null],
    ['HM', '22128', null, null, null],
    ['HM', '22129', null, null, TOO_SLOW],
    ['HM', '5749', null, null, TOO_FAST],
    ['HM', '5750', null, null, null],
    ['FM', '45011', null, null, null],
    ['FM', '45012', null, null, TOO_SLOW],
    ['FM', '20111', null, null, TOO_FAST],
    ['FM', '20112', null, null, null],
  ])('%s in %s', async (distance, time, kmError, timeError, resultError) => {
    const custom = /,|\./.test(distance);
    await render(<Screen />);
    await choose('Cự ly', custom ? 'Khác' : distance);
    if (custom) await type(KM, distance);
    await type(TIME, time);
    if (custom) expect(errorOf(KM)).toBe(kmError);
    expect(errorOf(TIME)).toBe(timeError);
    expect([TOO_SLOW, TOO_FAST].filter((text) => screen.queryByText(text))).toEqual(resultError ? [resultError] : []);
    if (kmError ?? timeError ?? resultError) return expect(button('Tính')).toBeDisabled();
    await press('Tính');
    noGarbage();
    expect(screen.getAllByText(/\/km/).length).toBeGreaterThan(0);
    if (name === 'Pace') return;
    await press('Cập nhật VDOT');
    expect(written('results')).toHaveLength(1);
    expect(written('vdot_history')).toHaveLength(1);
    databaseTakes();
  });

  it.each([
    [0, null],
    [42, null],
    [43, /hơn 6 tuần/],
    [84, /hơn 6 tuần/],
    [85, name === 'Pace' ? /hơn 12 tuần/ : /không cũ quá 12 tuần/],
  ])('a result %i days old', async (age, warning) => {
    await render(<Screen />);
    await type(TIME, '1917');
    await pick('result-date', day(-age));
    await press('Tính');
    noGarbage();
    const shown = [/hơn 6 tuần/, /hơn 12 tuần/, /không cũ quá 12 tuần/].filter((w) => screen.queryByText(w));
    expect(shown.map(String)).toEqual(warning ? [String(warning)] : []);
  });

  it('a result of tomorrow is refused', async () => {
    await render(<Screen />);
    await type(TIME, '1917');
    await pick('result-date', day(1));
    expect(screen.getByText('Ngày chạy không được sau hôm nay')).toBeOnTheScreen();
    expect(button('Tính')).toBeDisabled();
  });
});

describe('correcting the newest result', () => {
  it.each([
    ['1,5', '330', 81.7],
    ['42,195', '44948', 30],
    ['21,0975', '14500', 42.6],
    ['12,3456789', '10000', 42], // stored to the millimetre
  ])('%s km in %s rewrites the entry and its result', async (km, time, vdot) => {
    mockParams = { edit: '1' };
    const result = { id: 7, distanceM: 12345.678, durationS: 3000, date: toIsoDate(day(-10)), badConditions: false };
    mockPlanData.data = planData({ vdot: 51, vdotHistory: [{ id: 3, vdot: 51, appliedOn: toIsoDate(day(-10)), result }] });
    await render(<NewResultScreen />);
    expect(field('Quãng đường (km)').props.value).toBe('12,345678');
    await type('Quãng đường (km)', km);
    await type(TIME, time);
    await press('Tính');
    noGarbage();
    await press('Lưu sửa đổi');
    expect(written('vdot_history')).toEqual([{ vdot }]);
    expect(written('results')).toHaveLength(1);
    databaseTakes();
  });
});

describe('a link to the new-result screen with a bad query', () => {
  beforeEach(() => {
    const result = { id: 1, distanceM: 5000, durationS: 1196, date: toIsoDate(day(-30)), badConditions: false };
    mockPlanData.data = planData({ vdot: 50, vdotHistory: [{ id: 1, vdot: 50, appliedOn: toIsoDate(day(-30)), result }] });
  });
  it.each([
    [{ date: '' }],
    [{ date: '2026-02-30' }],
    [{ date: '0000-01-01' }],
    [{ date: '😀' }],
    [{ date: LONG_DIGITS }],
    [{ distance: '3K' }],
    [{ distance: ['HM', 'FM'] }],
    [{ date: 'NaN-NaN-NaN' }],
    [{ date: ['2026-12-01', '2026-12-02'] }], // the parameter twice
  ])('%j opens the form, and a time can be typed', async (params) => {
    mockParams = params;
    await render(<NewResultScreen />);
    await type(TIME, '1917');
    expect(button('Tính')).toBeEnabled();
  });
});

describe('create-plan: the goal', () => {
  const GOAL = 'Thời gian mục tiêu';
  const EXAMPLE = { HM: '14500 thành 1:45:00', FM: '43000 thành 4:30:00' };
  const RANGE = {
    HM: `Thời gian mục tiêu phải từ 57:52 đến 6:00:00, ví dụ ${EXAMPLE.HM}`,
    FM: `Thời gian mục tiêu phải từ 2:01:16 đến 6:00:00, ví dụ ${EXAMPLE.FM}`,
  };
  const SYNTAX = `Nhập đủ giờ, phút và giây (phút và giây dưới 60), ví dụ ${EXAMPLE.HM}`;
  const NEXT = 'Tiếp tục';

  it.each(timeCases(RANGE.HM, SYNTAX).map((c) => [title(c[0]), ...c] as const))('goal time %s', async (_, value, kept, error) => {
    await render(<CreatePlanScreen />);
    await type(GOAL, value);
    expect(field(GOAL).props.value).toBe(kept);
    expect(errorOf(GOAL)).toBe(error);
    if (value === '62,55') expect(button(NEXT)).toBeEnabled();
    else expect(button(NEXT)).toBeDisabled();
  });

  it.each([
    ['HM', '329', false], ['HM', '330', false], ['HM', '5751', false], ['HM', '5752', true], ['HM', '60000', true], ['HM', '60001', false],
    ['FM', '20115', false], ['FM', '20116', true], ['FM', '60000', true], ['FM', '60001', false],
  ] as const)('%s goal %s: accepted %s', async (goal, time, ok) => {
    await render(<CreatePlanScreen />);
    await choose('Mục tiêu', goal);
    await type(GOAL, time);
    expect(errorOf(GOAL)).toBe(ok ? null : RANGE[goal]);
    if (ok) expect(button(NEXT)).toBeEnabled();
    else expect(button(NEXT)).toBeDisabled();
  });

  it.each([
    [0, 'Ngày đua phải cách hôm nay ít nhất 12 tuần'],
    [83, 'Ngày đua phải cách hôm nay ít nhất 12 tuần'],
    [84, null],
    [182, null],
    [183, 'Ngày đua không được cách hôm nay quá 26 tuần'],
  ])('a race %i days out', async (days, error) => {
    await render(<CreatePlanScreen />);
    await type(GOAL, '14500');
    await pick('race-date', day(days));
    if (error) {
      expect(screen.getByText(error)).toBeOnTheScreen();
      expect(button(NEXT)).toBeDisabled();
    } else expect(button(NEXT)).toBeEnabled();
  });
});

const NAME = 'Tên';
const YEAR = 'Năm sinh';
const WEIGHT = 'Cân nặng (kg)';
const HEIGHT = 'Chiều cao (cm)';
const YEAR_RANGE = 'Nhập năm từ 1920 đến 2016';
const WEIGHT_RANGE = 'Nhập từ 30 đến 200 kg';
const HEIGHT_RANGE = 'Nhập từ 120 đến 220 cm';
type Outcome = { error: string } | { stored: unknown };
/** [field, column, text, the error, or what is stored] */
const PERSONAL: [string, string, string, Outcome][] = [
  ...([[YEAR, 'birth_year', YEAR_RANGE], [WEIGHT, 'weight_kg', WEIGHT_RANGE], [HEIGHT, 'height_cm', HEIGHT_RANGE]] as const).flatMap(([label, column, error]) =>
    VALUES.map((v): [string, string, string, Outcome] => {
      if (!v.trim()) return [label, column, v, { stored: null }];
      if (label === WEIGHT && v === '62,55') return [label, column, v, { stored: 62.6 }];
      return [label, column, v, { error }];
    }),
  ),
  [YEAR, 'birth_year', '1919', { error: YEAR_RANGE }],
  [YEAR, 'birth_year', '1920', { stored: 1920 }],
  [YEAR, 'birth_year', '2016', { stored: 2016 }],
  [YEAR, 'birth_year', '2017', { error: YEAR_RANGE }],
  [YEAR, 'birth_year', ' 1990 ', { stored: 1990 }],
  [YEAR, 'birth_year', '90', { error: YEAR_RANGE }],
  [WEIGHT, 'weight_kg', '29,9', { error: WEIGHT_RANGE }],
  [WEIGHT, 'weight_kg', '29,99', { error: WEIGHT_RANGE }],
  [WEIGHT, 'weight_kg', '30', { stored: 30 }],
  [WEIGHT, 'weight_kg', '30,04', { stored: 30 }],
  [WEIGHT, 'weight_kg', '199,96', { stored: 200 }],
  [WEIGHT, 'weight_kg', '200', { stored: 200 }],
  [WEIGHT, 'weight_kg', '200,04', { error: WEIGHT_RANGE }],
  [HEIGHT, 'height_cm', '119', { error: HEIGHT_RANGE }],
  [HEIGHT, 'height_cm', '120', { stored: 120 }],
  [HEIGHT, 'height_cm', '220', { stored: 220 }],
  [HEIGHT, 'height_cm', '221', { error: HEIGHT_RANGE }],
];
const NAMES: [string, string, string | null][] = [
  ['empty', '', null],
  ['spaces', '   ', null],
  ['digits', '0', '0'],
  ['precomposed Vietnamese', 'Nguyễn Thị Ánh', 'Nguyễn Thị Ánh'.normalize('NFC')],
  ['combined Vietnamese marks', 'Nguyễn Thị Ánh'.normalize('NFD'), 'Nguyễn Thị Ánh'.normalize('NFD')],
  ['emoji', 'Minh 🏃‍♂️', 'Minh 🏃‍♂️'],
  ['Arabic', '٣٠', '٣٠'],
  ['SQL and quotes', `'; drop table profiles; -- "\\`, `'; drop table profiles; -- "\\`],
  ['100 letters', 'ễ'.repeat(100), 'ễ'.repeat(100)],
  ['101 letters', 'ễ'.repeat(101), 'ễ'.repeat(100)],
  ['10,000 letters', LONG_TEXT, 'a'.repeat(100)],
  ['50 emoji', '😀'.repeat(50), '😀'.repeat(50)],
];

describe('personal info', () => {
  const saved = { displayName: 'Cũ', birthYear: 1980, sex: 'male' as const, weightKg: 70, heightCm: 170 };
  beforeEach(() => {
    mockPlanData.data = planData({ profile: saved });
  });

  it.each(PERSONAL.map(([l, c, v, e]) => [l, title(v), c, v, e] as const))('%s %s', async (label, _, column, value, expected) => {
    await render(<PersonalInfoScreen />);
    await type(label, value);
    if ('error' in expected) {
      expect(errorOf(label)).toBe(expected.error);
      return expect(button('Lưu')).toBeDisabled();
    }
    expect(errorOf(label)).toBeNull();
    await press('Lưu');
    expect(written('profiles')).toEqual([expect.objectContaining({ [column]: expected.stored })]);
    databaseTakes();
  });

  it.each(NAMES)('name: %s', async (_, typed, stored) => {
    await render(<PersonalInfoScreen />);
    await type(NAME, typed);
    await press('Lưu');
    expect(written('profiles')).toEqual([expect.objectContaining({ display_name: stored })]);
    databaseTakes();
  });

  // The database takes 100 characters, the app cuts at 100 UTF-16 units: an emoji is two.
  it('name: 100 emoji are all kept, as the database takes them', async () => {
    await render(<PersonalInfoScreen />);
    await type(NAME, '😀'.repeat(100));
    await press('Lưu');
    databaseTakes();
    expect(written('profiles')[0].display_name).toBe('😀'.repeat(100));
  });

  it('name: a cut never leaves half an emoji, which the database refuses', async () => {
    await render(<PersonalInfoScreen />);
    await type(NAME, 'a' + '😀'.repeat(60));
    await press('Lưu');
    databaseTakes();
  });
});

const KM = 'Km mỗi tuần, trung bình 6 tuần qua';
const LONGEST = 'Buổi chạy dài nhất trong 6 tuần qua';
const [LONGEST_KM, LONGEST_MIN] = ['Số km', 'Số phút'];
const NEXT = 'Tiếp tục';
const goalOf = (goal: 'HM' | 'FM', days = 126) => ({ goal, raceDate: day(days), goalTime: goal === 'HM' ? '1:45:00' : '3:45:00' });

/** The rest of create-plan with the real screens: generate, tick, save. */
const createPlan = async () => {
  const generating = await render(<PlanGeneratingScreen />);
  expect(getPlanDraft().checked).toBeDefined();
  await generating.unmount();
  await render(<PlanReviewScreen />);
  noGarbage();
  await fireEvent.press(screen.getByRole('checkbox'));
  await press('Lưu giáo án');
  expect(written('create_plan')).toHaveLength(1);
  databaseTakes();
};

describe('create-plan: the runner profile', () => {
  const open = async (goal: 'HM' | 'FM' = 'HM', days?: number) => {
    patchPlanDraft({ goal: goalOf(goal, days) });
    const view = await render(<RunnerProfileScreen />);
    await choose('Bạn đã chạy đều được bao lâu?', '4 đến 5 tuần');
    if (goal === 'FM') await choose('6 tuần qua bạn có tập chạy nhanh không (tempo, interval, biến tốc)?', 'Có');
    return view;
  };
  const number = (example: number) => `Nhập một số, ví dụ ${example}`;
  const WEEK = 'Nhập từ 0 đến 200 km';
  const RUN = 'Nhập từ 5 đến 50 km, không quá số km mỗi tuần';
  const MIN = 'Nhập từ 20 đến 300 phút. Quãng đường ước tính không được quá số km mỗi tuần';
  /** The three plan numbers refuse the same syntax; what is a number then meets its own range. */
  const cases = (example: number, range: string, taken: Value[]) =>
    VALUES.map((v) => [title(v), v, v === '' || taken.includes(v) ? null : /^\d+([.,]\d+)?$/.test(v) ? range : number(example)] as const);

  it.each(cases(40, WEEK, ['0', '0000', '21,0975', '21.0975', '62,55']))('km a week %s', async (_, value, error) => {
    await open();
    await type(KM, value);
    expect(errorOf(KM)).toBe(error);
    expect(button(NEXT)).toBeDisabled(); // the longest run is still missing
  });

  it.each(cases(15, RUN, ['21,0975', '21.0975']))('longest run in km %s', async (_, value, error) => {
    await open();
    await type(KM, '40');
    await type(LONGEST_KM, value);
    expect(errorOf(LONGEST_KM)).toBe(error);
    if (value.startsWith('21') && !error) expect(button(NEXT)).toBeEnabled();
    else expect(button(NEXT)).toBeDisabled();
  });

  it.each(cases(90, MIN, ['62,55']))('longest run in minutes %s', async (_, value, error) => {
    await open();
    await type(KM, '40');
    await choose(LONGEST, 'Phút');
    await type(LONGEST_MIN, value);
    // 21 minutes are within 20–300, but the run they stand for is under 5 km.
    expect(errorOf(LONGEST_MIN)).toBe(value.startsWith('21') && error === MIN ? 'Quãng đường ước tính của buổi này dưới 5 km. Cần một buổi chạy dài ít nhất 5 km trong 6 tuần qua.' : error);
    if (value === '62,55') expect(button(NEXT)).toBeEnabled();
    else expect(button(NEXT)).toBeDisabled();
  });

  it.each(PERSONAL.map(([l, c, v, e]) => [l, title(v), c, v, e] as const))('%s %s', async (label, _, column, value, expected) => {
    await open();
    await type(KM, '40');
    await type(LONGEST_KM, '15');
    await type(label, value);
    if ('error' in expected) {
      expect(errorOf(label)).toBe(expected.error);
      return expect(button(NEXT)).toBeDisabled();
    }
    expect(errorOf(label)).toBeNull();
    await press(NEXT);
    const { birthYear, weightKg, heightCm } = getPlanDraft().personal ?? {};
    expect({ birth_year: birthYear, weight_kg: weightKg, height_cm: heightCm }).toMatchObject({ [column]: expected.stored });
  });

  // [goal, days to the race, km a week, longest run, its unit, VDOT, runs a week]; every row is accepted and saved.
  it.each([
    ['HM', 84, '40', '40', 'Km', 50, '3'], // the longest run is the whole week
    ['HM', 84, '19', '5', 'Km', 30, '3'], // the smallest HM plan
    ['HM', 182, '200', '50', 'Km', 85, '7'], // the biggest one
    ['HM', 126, '200,000', '300', 'Phút', 40, '7'],
    ['HM', 126, '40,123456', '15,987654', 'Km', 50, '5'],
    ['HM', 126, '62.55', '62,55', 'Phút', 47.3, '6'],
    ['FM', 84, '20', '20', 'Km', 30, '3'],
    ['FM', 84, '20', '5', 'Km', 85, '4'],
    ['FM', 182, '200', '50', 'Km', 85, '6'],
    ['FM', 182, '200', '300', 'Phút', 30, '6'],
    ['FM', 126, '40,123456', '15,987654', 'Km', 50, '5'],
  ] as const)('%s in %i days, %s km a week, longest %s %s, VDOT %d, %s runs', async (goal, days, km, longest, unit, vdot, runs) => {
    mockPlanData.data = planData({ vdot });
    const view = await open(goal, days);
    await type(KM, km);
    await choose(LONGEST, unit);
    await type(unit === 'Km' ? LONGEST_KM : LONGEST_MIN, longest);
    await choose('Số buổi mỗi tuần', runs);
    await press(NEXT);
    expect(mockRouter.navigate).toHaveBeenCalledWith(goal === 'FM' ? '/create-plan/plans' : '/create-plan/generating');
    await view.unmount();
    await createPlan();
  });

  it.each([
    ['HM', 30, '18,9', '19'], ['HM', 50, '25,9', '26'], ['FM', 50, '19,9', '20'],
  ] as const)('%s at VDOT %d: %s km a week is too little, %s is enough', async (goal, vdot, below, enough) => {
    mockPlanData.data = planData({ vdot });
    await open(goal);
    await type(LONGEST_KM, '10');
    await type(KM, below);
    expect(screen.getByText(`Giáo án ${goal === 'FM' ? 'marathon' : 'half marathon'} cần bạn đang chạy ít nhất ${enough} km mỗi tuần. Hãy tăng dần số km rồi quay lại tạo giáo án.`)).toBeOnTheScreen();
    expect(button(NEXT)).toBeDisabled();
    await type(KM, enough);
    expect(button(NEXT)).toBeEnabled();
  });

  it.each([
    [KM, '200', '40', null], [KM, '200,1', '40', WEEK],
    [LONGEST_KM, '40', '5', null], [LONGEST_KM, '40', '4,9', RUN],
    [LONGEST_KM, '100', '50', null], [LONGEST_KM, '100', '50,1', RUN],
    [LONGEST_KM, '40', '40', null], [LONGEST_KM, '40', '40,001', RUN], [LONGEST_KM, '30,1', '30,1', null],
  ])('%s: %s km a week, longest %s', async (label, km, longest, error) => {
    await open();
    await type(KM, km);
    await type(LONGEST_KM, longest);
    expect(errorOf(label)).toBe(error);
    if (error) expect(button(NEXT)).toBeDisabled();
    else expect(button(NEXT)).toBeEnabled();
  });

  it.each([[85, '19,9', MIN], [85, '20', null], [40, '300', null], [40, '300,1', MIN]])('VDOT %d, longest run of %s minutes, 200 km a week', async (vdot, min, error) => {
    mockPlanData.data = planData({ vdot });
    await open();
    await type(KM, '200');
    await choose(LONGEST, 'Phút');
    await type(LONGEST_MIN, min);
    expect(errorOf(LONGEST_MIN)).toBe(error);
  });

  // 40 minutes are about 4,5 km at VDOT 30, and 300 are about 51 km at VDOT 50: outside 5–50 km, which the text does not say.
  it.each([[30, '20', '40'], [50, '30', '25'], [50, '200', '300']])('VDOT %d, %s km a week, %s minutes: a refusal does not ask for what was typed', async (vdot, km, min) => {
    mockPlanData.data = planData({ vdot });
    await open();
    await type(KM, km);
    await choose(LONGEST, 'Phút');
    await type(LONGEST_MIN, min);
    expect(errorOf(LONGEST_MIN)).not.toBe(MIN);
  });

  it('a first result, a full profile and the plan are saved together', async () => {
    mockPlanData.data = planData();
    setPendingResult({ distanceM: 21097.5, durationS: 6300, date: toIsoDate(day(-84)) });
    const view = await open();
    await type(KM, '40');
    await type(LONGEST_KM, '15');
    await type(NAME, 'Nguyễn 🏃'.normalize('NFD'));
    await type(YEAR, '2016');
    await type(WEIGHT, '62,55');
    await type(HEIGHT, '220');
    await press(NEXT);
    await view.unmount();
    await createPlan();
    expect(writes.map(([table]) => table)).toEqual(['profiles', 'results', 'vdot_history', 'create_plan']);
  });

  // The runner who ran little lately is the one who must read why (spec 7.4: HM and FM have a minimum of km a week).
  it.each([['HM', '0'], ['HM', '4'], ['FM', '0']] as const)('%s, %s km a week: the screen says how many km a plan needs', async (goal, km) => {
    await open(goal);
    await type(KM, km);
    await type(LONGEST_KM, km);
    expect(button(NEXT)).toBeDisabled();
    expect(screen.getByText(/cần bạn đang chạy ít nhất \d+ km mỗi tuần/)).toBeOnTheScreen();
  });
});
