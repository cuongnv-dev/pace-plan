import { addDays, daysBetween, generatePlan, mondayWeeks, sessionKm, sessionsKm, weekSessionsKm, type FmPlanId, type Plan, type PlanInput, type RunLog } from '@paceplan/core';

import { sessionTitle } from '@/components';
import i18n from '@/i18n';

import { runLog } from '../testData';
import { planWeeks, spokenDay, spokenWeek } from '../planWeeks.logic';

const t = i18n.t.bind(i18n);
// 2027-04-24 is a Saturday.
const hm: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-24', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+',
};
const fm: PlanInput = { ...hm, goal: 'FM', raceDate: '2027-04-20', goalTimeS: 14400, fastWorkouts6w: true, fmPlan: '2Q' };
/** 22 weeks with few km: the base weeks before the 18 book weeks hold no session (D5d). */
const sparse: PlanInput = { ...fm, raceDate: addDays(fm.today, 154), currentKmPerWeek: 5, longestRunKm: 5, vdot: 70 };
const views = (plan: Plan, today = '2026-12-16') => planWeeks(plan, today, t);
const kmNumber = (total: string) => Number(/^Tổng: (\d+) km$/.exec(total)?.[1] ?? 0);

describe('planWeeks', () => {
  it('every week is Monday to Sunday; the days before the plan and after the race are outside it', () => {
    const weeks = views(generatePlan(hm)); // Wednesday 16/12 to Saturday 24/04
    for (const { days } of weeks) expect(days.map((d) => d.weekday)).toEqual(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
    expect(weeks[0]).toMatchObject({ title: 'Tuần 1', range: '14/12 – 20/12', isCurrent: true });
    expect(weeks[0].days.map((d) => d.outside)).toEqual([true, true, false, false, false, false, false]);
    expect(weeks[0].days[0].label).toBe('Thứ Hai 14 tháng 12, Ngoài giáo án');
    const last = weeks[weeks.length - 1];
    expect(last).toMatchObject({ title: `Tuần ${weeks.length}`, range: '19/04 – 25/04', tags: ['Giảm tải'] });
    expect(last.days[5]).toMatchObject({ date: hm.raceDate, day: '24', outside: false, session: { title: 'Ngày đua', km: '21,1 km', zone: null } });
    expect(last.days[6]).toMatchObject({ outside: true, session: null });
  });

  it('a week that holds only the race does not say 0 km', () => {
    expect(views(generatePlan({ ...fm, raceDate: '2027-04-19' })).at(-1)?.total).toBe('Ngày đua');
  });

  it.each<[string, PlanInput]>([
    ['HM', hm],
    ['HM, 3 runs', { ...hm, runsPerWeek: 3 }],
    ...(['2Q', 'cycle4', 'cycle5', 'final12', 'final18', 'final18Time', 'basic'] as FmPlanId[]).map((fmPlan): [string, PlanInput] => [
      fmPlan,
      { ...fm, fmPlan, currentKmPerWeek: fmPlan.startsWith('final18') ? 130 : 60, ...(fmPlan === 'final12' ? { raceDate: addDays(fm.today, 84) } : {}) },
    ]),
    ['weeks with no session', sparse],
  ])('%s: the days run on without a gap, each session shows once, no day is missing', (_n, input) => {
    const plan = generatePlan(input);
    const days = views(plan).flatMap((w) => w.days);
    days.forEach((d, i) => expect(d.date).toBe(addDays(days[0].date, i)));
    const sessions = plan.weeks.flatMap((w) => w.sessions);
    const shown = days.filter((d) => d.session);
    expect(shown.map((d) => [d.date, d.session?.title])).toEqual(sessions.map((s) => [s.date, sessionTitle(s, t)]));
    for (const d of shown) expect(d.session?.km).toMatch(/^\d+(,\d)? km$/);
  });

  it('the total is the km of the sessions without the race, to the nearest km', () => {
    const plan = generatePlan(hm);
    const sessions = plan.weeks.flatMap((w) => w.sessions).filter((s) => s.kind !== 'race');
    const weeks = views(plan);
    const totals = weeks.map(({ days }) =>
      Math.round(sessions.filter((s) => days.some((d) => d.date === s.date)).reduce((sum, s) => sum + sessionKm(s), 0) + 1e-6));
    expect(weeks.map((w) => kmNumber(w.total))).toEqual(totals);
  });

  it('a week with no session says so and has only rest days (D5d)', () => {
    const empty = views(generatePlan(sparse)).filter((w) => w.days.every((d) => !d.session));
    expect(empty.length).toBeGreaterThan(0);
    for (const { total } of empty) expect(total).toBe('Không có bài tập');
  });

  it('marks one current week and one today, also on a rest day; none after race day', () => {
    const plan = generatePlan(hm);
    for (let n = 0; n <= daysBetween(hm.today, hm.raceDate); n++) {
      const today = addDays(hm.today, n);
      const current = views(plan, today).filter((w) => w.isCurrent);
      expect(current).toHaveLength(1);
      expect(current[0].days.filter((d) => d.isToday).map((d) => d.date)).toEqual([today]);
      expect(views(plan, today).flatMap((w) => w.days).filter((d) => d.isToday)).toHaveLength(1);
    }
    const after = views(plan, addDays(hm.raceDate, 1));
    expect(after.some((w) => w.isCurrent || w.days.some((d) => d.isToday))).toBe(false);
  });

  it('a week has at most one tag', () => {
    const plan = generatePlan({ ...fm, fmPlan: 'cycle4', raceDate: '2027-06-08' });
    const tags = views(plan).map((w) => w.tags);
    expect(new Set(tags.flat())).toEqual(new Set(['Tuần hồi phục', 'Giảm tải']));
    for (const list of tags) expect(list.length).toBeLessThanOrEqual(1);
  });
});

describe('what was run', () => {
  const plan = generatePlan(hm);
  const sessions = plan.weeks.flatMap((w) => w.sessions);
  const sessionIds = Object.fromEntries(sessions.map((s, i) => [s.date, 100 + i]));
  const week = mondayWeeks(plan)[2]; // 28/12 to 03/01
  const planned = weekSessionsKm(week);
  const [first, second] = week.sessions;
  const restDay = Array.from({ length: 7 }, (_, i) => addDays(week.start, i)).find((d) => !sessionIds[d]) ?? '';
  const run = (date: string, distanceM: number, patch: Partial<RunLog> = {}) => runLog({ uuid: `${date}-${distanceM}`, date, distanceM, ...patch });
  const matched = (date: string, distanceM: number) => run(date, distanceM, { sessionId: sessionIds[date] });
  const withRuns = (runs: RunLog[], of = plan, today = addDays(week.start, 6), pastRaces = {}) => planWeeks(of, today, t, { runs, sessionIds, pastRaces });
  const shown = (runs: RunLog[]) => withRuns(runs)[2];
  const dayOf = (runs: RunLog[], date: string) => shown(runs).days.find((d) => d.date === date);

  it('a week says the km of every run, the planned km beside its total, and the percentage', () => {
    const view = shown([matched(first.date, 8200), run(second.date, 10060), run(restDay, 6000, { freeRun: true }), run(addDays(week.start, -1), 5000)]);
    const done = `Đã chạy 24,3/${planned} km (${Math.round((24.26 / sessionsKm(week)) * 100)}%)`;
    const spokenDone = `Đã chạy 24,3 trên ${planned} km (${Math.round((24.26 / sessionsKm(week)) * 100)} phần trăm)`;
    expect(view).toMatchObject({ total: `Tổng: ${planned} km`, done, spokenDone });
    expect(view.label).toContain(`Tổng: ${planned} km, ${spokenDone}`);
  });

  it('more than planned is shown as it is', () => {
    expect(shown([matched(first.date, sessionsKm(week) * 1500)]).done).toContain('(150%)');
  });

  it('running exactly what is planned reads 100%, also in a week of a few km', () => {
    const only = { date: first.date, kind: 'easy' as const, steps: [{ zone: 'E' as const, distanceM: 2580 }] };
    const small = { ...plan, weeks: plan.weeks.map((w) => ({ ...w, sessions: w.sessions.some((s) => s.date === first.date) ? [only] : [] })) };
    const view = withRuns([matched(first.date, 2580)], small)[2];
    expect(view).toMatchObject({ total: 'Tổng: 3 km', done: 'Đã chạy 2,6/3 km (100%)' });
  });

  it('a week without runs, without `done` or still to come says nothing', () => {
    expect(shown([]).done).toBeNull();
    expect(views(plan).every((w) => w.done === null && w.days.every((d) => d.run === null))).toBe(true);
    expect(withRuns([run(restDay, 5000)], plan, addDays(week.start, -1))[2].done).toBeNull();
  });

  it.each<[string, Plan['weeks'][number]['sessions']]>([
    ['only the race planned', [sessions[sessions.length - 1]]],
    ['nothing planned', []],
  ])('a week with %s shows the km alone', (_n, kept) => {
    const race = sessions[sessions.length - 1];
    const bare = { ...plan, weeks: plan.weeks.map((w) => ({ ...w, sessions: w.sessions.filter((s) => kept.includes(s)) })) };
    const runs = [run(addDays(race.date, -3), 5000, { freeRun: true }), matched(race.date, 21300)]; // the race is not in the week km
    expect(withRuns(runs, bare, race.date).at(-1)?.done).toBe('Đã chạy 5 km');
  });

  it('a week where only the race was run says nothing: the race is not in the week km', () => {
    const race = sessions[sessions.length - 1];
    const last = withRuns([matched(race.date, 21300)], plan, race.date).at(-1);
    expect(last?.done).toBeNull();
    expect(last?.days.find((d) => d.date === race.date)?.run).toBe('21,3 km');
  });

  describe('race day', () => {
    const race = sessions[sessions.length - 1];
    const doneOf = (runs: RunLog[]) => withRuns([run(addDays(race.date, -3), 5000, { freeRun: true }), ...runs], plan, race.date).at(-1)?.done;

    it('until a run is tied to the race, no run of its day is in the week km, a released one neither (B45)', () => {
      expect(doneOf([run(race.date, 21300)])).toMatch(/^Đã chạy 5\//);
      expect(doneOf([run(race.date, 21300), run(race.date, 2000, { freeRun: true })])).toMatch(/^Đã chạy 5\//);
      expect(doneOf([run(race.date, 21300, { freeRun: true }), run(race.date, 2000)])).toMatch(/^Đã chạy 5\//);
    });

    it('once the race is tied, the other runs of that day count', () => {
      expect(doneOf([matched(race.date, 21300), run(race.date, 2000)])).toMatch(/^Đã chạy 7\//);
    });

    it('the race of an archived plan stays out too, tied or not (B44)', () => {
      const day = week.start;
      const doneWith = (runs: RunLog[]) => withRuns([run(addDays(day, 1), 5000), ...runs], plan, addDays(day, 6), { [day]: 9 })[2].done;
      expect(doneWith([run(day, 21300, { sessionId: 9 }), run(day, 2000)])).toMatch(/^Đã chạy 7\//);
      expect(doneWith([run(day, 21300), run(day, 2000)])).toMatch(/^Đã chạy 5\//);
    });
  });

  it('the percent leaves the optional sessions out of the planned km; the total has them (B49)', () => {
    const optional = { ...plan, weeks: plan.weeks.map((w) => ({ ...w, sessions: w.sessions.map((s) => (s === first ? { ...s, optional: true as const } : s)) })) };
    const required = { sessions: week.sessions.filter((s) => s !== first) };
    const view = withRuns([matched(second.date, sessionsKm(required) * 1000)], optional)[2];
    expect(view.total).toBe(`Tổng: ${planned} km`);
    expect(view.done).toContain(`/${weekSessionsKm(required)} km (100%)`);
    const free = withRuns([run(restDay, sessionsKm(required) * 1000)], optional)[2]; // a free run still counts as run
    expect(free.done).toBe(view.done);
  });

  it('runs of the first week before the plan began are shown and counted there (B48)', () => {
    const [monday, tuesday] = [addDays(hm.today, -2), addDays(hm.today, -1)];
    const [view] = withRuns([run(monday, 9000), run(tuesday, 5000, { sessionId: 9 })], plan, hm.today);
    expect(view.done).toMatch(/^Đã chạy 14\//);
    expect(view.days.slice(0, 2)).toMatchObject([
      { outside: true, run: '9 km', tied: false, opens: true, label: 'Thứ Hai 14 tháng 12, Ngoài giáo án, đã chạy 9 km' },
      { outside: true, run: '5 km', tied: false, opens: true },
    ]);
  });

  it('a session day shows the km of all its runs; it is done when one is tied, and says so (B47)', () => {
    const day = dayOf([run(first.date, 3000, { freeRun: true }), matched(first.date, 8240)], first.date);
    expect(day).toMatchObject({ run: '11,2 km', runKm: '11,2', tied: true, opens: true });
    expect(day?.label).toMatch(/, đã ghép với một buổi chạy, đã chạy 11,2 km$/);
  });

  it.each<[string, Partial<RunLog>]>([
    ['an unanswered run', {}],
    ['a free run', { freeRun: true }],
    ['a run of another plan', { sessionId: 9 }],
  ])('a session day with %s shows its km, but is not done', (_n, patch) => {
    const runs = [run(first.date, 8200, patch)];
    expect(dayOf(runs, first.date)).toMatchObject({ run: '8,2 km', tied: false });
    expect(dayOf(runs, first.date)?.label).not.toContain('đã ghép');
    expect(shown(runs).done).toContain('Đã chạy 8,2/');
  });

  it('a rest day shows its runs together', () => {
    const day = dayOf([run(restDay, 3040), run(restDay, 5040, { freeRun: true })], restDay);
    expect(day).toMatchObject({ session: null, run: '8,1 km', tied: false, opens: true });
    expect(dayOf([], restDay)).toMatchObject({ run: null, opens: false });
    expect(day?.label).toMatch(/, Nghỉ, đã chạy 8,1 km$/);
  });
});

describe('spoken labels', () => {
  const session = { title: 'Threshold (T)', km: '10 km', zone: 'T' as const };
  const day = { date: '2026-12-16', weekday: 'T4', day: '16', isToday: false, outside: false, session, label: '' };

  it('a day is one phrase, today said in words', () => {
    expect(spokenDay(day, t)).toBe('Thứ Tư 16 tháng 12, Threshold (T), 10 km');
    expect(spokenDay({ ...day, isToday: true, session: null }, t)).toBe('Hôm nay, Thứ Tư 16 tháng 12, Nghỉ');
  });

  it('a week says its range in words, whether it is this week, its total and its tags', () => {
    const week = { index: 3, title: 'Tuần 3', range: '16/12 – 17/12', total: 'Tổng: 42 km', tags: ['Giảm tải'], isCurrent: true, days: [day, { ...day, date: '2026-12-17' }] };
    expect(spokenWeek(week, t)).toBe('Tuần 3, Tuần này, Thứ Tư 16 tháng 12 đến Thứ Năm 17 tháng 12, Tổng: 42 km, Giảm tải');
    expect(spokenWeek({ ...week, isCurrent: false, total: 'Không có bài tập', tags: [] }, t)).toBe('Tuần 3, Thứ Tư 16 tháng 12 đến Thứ Năm 17 tháng 12, Không có bài tập');
  });
});
