import { addDays, daysBetween, generatePlan, sessionKm, type FmPlanId, type Plan, type PlanInput } from '@paceplan/core';

import { sessionTitle } from '@/components';
import i18n from '@/i18n';

import { planSummary, planWeeks, spokenDay, spokenWeek } from '../plan.logic';

const t = i18n.t.bind(i18n);
// 2027-04-24 is a Saturday.
const hm: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-24', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+',
};
const fm: PlanInput = { ...hm, goal: 'FM', raceDate: '2027-04-20', goalTimeS: 14400, fastWorkouts6w: true, fmPlan: '2Q' };
/** 2Q with few km: some weeks hold no session (D5d). */
const sparse: PlanInput = { ...fm, raceDate: addDays(fm.today, 84), currentKmPerWeek: 20, longestRunKm: 5, vdot: 70 };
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
    expect(last.days[5]).toMatchObject({ date: hm.raceDate, day: '24', outside: false, session: { title: 'Ngày thi đấu', km: '21,1 km', zone: null } });
    expect(last.days[6]).toMatchObject({ outside: true, session: null });
  });

  it('a week that holds only the race does not say 0 km', () => {
    expect(views(generatePlan({ ...fm, raceDate: '2027-04-19' })).at(-1)?.total).toBe('Ngày thi đấu');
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

  it('the total is the km of the sessions without the race, floored; the summary shows the largest', () => {
    const plan = generatePlan(hm);
    const sessions = plan.weeks.flatMap((w) => w.sessions).filter((s) => s.kind !== 'race');
    const weeks = views(plan);
    const totals = weeks.map(({ days }) =>
      Math.floor(sessions.filter((s) => days.some((d) => d.date === s.date)).reduce((sum, s) => sum + sessionKm(s), 0) + 1e-9));
    expect(weeks.map((w) => kmNumber(w.total))).toEqual(totals);
    expect(planSummary({ input: hm, plan }, t).volume).toBe(`${weeks.length} tuần · cao nhất ${Math.max(...totals)} km/tuần`);
  });

  it('a week with no session says so and has only rest days (D5d)', () => {
    const empty = views(generatePlan(sparse)).filter((w) => w.days.every((d) => !d.session));
    expect(empty.length).toBeGreaterThan(0);
    for (const { total } of empty) expect(total).toBe('Không có buổi chạy');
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

describe('planSummary', () => {
  it('HM has no plan name, FM has one', () => {
    expect(planSummary({ input: hm, plan: generatePlan(hm) }, t)).toMatchObject({ name: 'Half marathon', race: 'Ngày đua 24/04/2027 · Mục tiêu 1:45:00' });
    expect(planSummary({ input: fm, plan: generatePlan(fm) }, t)).toMatchObject({
      name: 'Marathon · Hai buổi chính mỗi tuần',
      race: 'Ngày đua 20/04/2027 · Mục tiêu 4:00:00',
    });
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
    expect(spokenWeek({ ...week, isCurrent: false, total: 'Không có buổi chạy', tags: [] }, t)).toBe('Tuần 3, Thứ Tư 16 tháng 12 đến Thứ Năm 17 tháng 12, Không có buổi chạy');
  });
});
