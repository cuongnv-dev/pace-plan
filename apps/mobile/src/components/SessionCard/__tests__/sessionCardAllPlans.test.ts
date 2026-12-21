import { generatePlan, pacesForVdot, sessionKm, suggestFmPlan, type FmPlanId, type PlanInput, type Session, type Step, type ZonePaces } from '@paceplan/core';

import type { PlanData } from '@/data/planApi';
import { planSummary } from '@/data/planSummary.logic';
import { planWeeks } from '@/data/planWeeks.logic';
import { sessionPaces } from '@/data/sessionPaces.logic';
import i18n from '@/i18n';
import { planOptions } from '@/screens/plan-choice/planChoice.logic';
import { reviewView } from '@/screens/plan-review/planReview.logic';
import { adviceKeys } from '@/screens/session/session.logic';

import { barZone, sessionCard, sessionLines, spokenLine, type SessionLine, type SessionPart } from '../sessionCard.logic';

/**
 * What the runner reads against what core planned, for every session of 13 plans: the card's words are read back by a reader
 * that shares no code with the card. A failure lists the session, its raw steps and the lines.
 */
const t = i18n.t.bind(i18n);

const base: PlanInput = {
  goal: 'FM', today: '2026-12-21', raceDate: '2027-04-25', goalTimeS: 14400, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 24,
  longestRunMin: 150, vdot: 45, fastWorkouts6w: true, consistentWeeks: '6+',
};
const hm = { goal: 'HM', raceDate: '2027-06-06', goalTimeS: 7200, longestRunKm: 14 } as const;
const high = { currentKmPerWeek: 130, longestRunKm: 28, runsPerWeek: 6 } as const;
const fm = (fmPlan: FmPlanId, vdot: number, over: Partial<PlanInput> = {}): [string, PlanInput] => [`${fmPlan}, VDOT ${vdot}`, { ...base, fmPlan, vdot, ...over }];
const PLANS: [string, PlanInput][] = [
  ['HM, VDOT 32', { ...base, ...hm, vdot: 32, currentKmPerWeek: 30, runsPerWeek: 4 }],
  ['HM, VDOT 45', { ...base, ...hm, vdot: 45, currentKmPerWeek: 50 }],
  ['HM, VDOT 58', { ...base, ...hm, vdot: 58, currentKmPerWeek: 80, runsPerWeek: 7 }],
  fm('basic', 32, { currentKmPerWeek: 25, longestRunKm: 8, runsPerWeek: 4 }),
  fm('basic', 45, { currentKmPerWeek: 30, longestRunKm: 12 }),
  fm('2Q', 45),
  fm('2Q', 58, { currentKmPerWeek: 100 }),
  fm('cycle4', 45, { raceDate: '2027-06-20' }),
  fm('cycle5', 45),
  fm('final18', 50, high),
  fm('final18', 58, high),
  fm('final18Time', 58, high),
  fm('final12', 58, { currentKmPerWeek: 90, raceDate: '2027-03-21' }),
];

// ---- The reader: words to numbers ----
type Size = { m?: number; s?: number };
type Read = { zone: string; strides: boolean; times: number; size: Size; rest: (Size & { how: string; afterLast: boolean }) | null; pace: number[]; part: string | null };

const km = (text: string) => Number(text.replace(' km', '').replace(',', '.'));
const clock = (text: string) => Number(text.split(':')[0]) * 60 + Number(text.split(':')[1]);
const readSize = (text: string): Size => {
  if (/^\d+(,\d+)? km$/.test(text)) return { m: Math.round(km(text) * 1000) };
  if (/^\d+ m$/.test(text)) return { m: parseInt(text, 10) };
  const time = /^(?:(\d+) phút)? ?(?:(\d+) giây)?$/.exec(text);
  if (!text || !time) throw new Error(`cannot read the size "${text}"`);
  return { s: Number(time[1] ?? 0) * 60 + Number(time[2] ?? 0) };
};
const HOW: Record<string, string> = { 'Chạy nhẹ': 'jog', 'Đi bộ': 'walk', 'Nghỉ hoàn toàn': 'rest' };
const readLine = (line: SessionLine, part: string | null): Read => {
  const [, times, size] = /^(?:(\d+) × )?(.+)$/.exec(line.text) ?? [];
  const rest = line.rest === null ? null : /^(Chạy nhẹ|Đi bộ|Nghỉ hoàn toàn) (.+?)( giữa các lần| sau mỗi lần)?$/.exec(line.rest);
  if (rest === undefined || (line.rest !== null && !rest)) throw new Error(`cannot read the rest "${line.rest}"`);
  if (rest && !!times !== !!rest[3]) throw new Error(`"${line.text}" with "${line.rest}"`);
  return {
    zone: line.zone, strides: !!line.name?.startsWith('Strides'), times: Number(times ?? 1), size: readSize(size), part,
    rest: rest && { ...readSize(rest[2]), how: HOW[rest[1]], afterLast: rest[3] !== ' giữa các lần' },
    pace: line.pace?.replace('/km', '').split('–').map(clock) ?? [],
  };
};
/** The lines one after the other, each repeated block written out. */
const readParts = (parts: SessionPart[]): Read[] =>
  parts.flatMap(({ title, lines }) => {
    const out: Read[] = [];
    for (let i = 0; i < lines.length; i += lines[i].blockLines ?? 1) {
      const block = lines.slice(i, i + (lines[i].blockLines ?? 1)).map((l) => readLine(l, title));
      for (let n = 0; n < (lines[i].times ?? 1); n++) out.push(...block);
    }
    return out;
  });

// ---- What the steps ask for, by the sentences of spec 6 ----
const isFast = (zone: string) => zone !== 'E' && zone !== 'W';
const act = (what: string, { m, s }: Size) => `${what} ${s ? `${s} s` : `${m} m`}`;
const stepSize = ({ durationS, distanceM }: Step): Size => (durationS ? { s: durationS } : { m: Math.round(distanceM ?? 0) });
/** Every run and rest in order. "sau mỗi lần" when another fast step follows the reps, none between the last fast step and the closing easy run. */
const stepActs = (steps: Step[]): string[] =>
  steps.flatMap((step, i) => {
    const { zone, repeat = 1, recoveryM, recoveryS, recovery = '' } = step;
    const rest = recoveryS ? act(recovery, { s: recoveryS }) : recoveryM ? act('jog', { m: recoveryM }) : null; // a timed jog or walk also holds its metres
    const next = steps.slice(i + 1, repeat > 1 ? i + 2 : undefined);
    const afterLast = isFast(zone) ? next.some((s) => isFast(s.zone)) : repeat === 1 && next.length > 0;
    return Array.from({ length: repeat }, (_, n) => [act(zone, stepSize(step)), ...(rest && (n < repeat - 1 || afterLast) ? [rest] : [])]).flat();
  });
const cardActs = (lines: Read[]): string[] =>
  lines.flatMap(({ zone, times, size, rest }) =>
    Array.from({ length: times }, (_, n) => [act(zone, size), ...(rest && (n < times - 1 || rest.afterLast) ? [act(rest.how, rest)] : [])]).flat());

const WALK_S_PER_KM = 600; // 6 km/h, spec 7.3
/** Km and seconds of a runner who does each line at the pace beside it, easy running at `easy`. */
const follow = (lines: Read[], easy: number) => {
  const sum = { km: 0, stridesKm: 0, s: 0 };
  for (const { zone, strides, times, size, rest, pace } of lines) {
    const own = zone === 'W' ? WALK_S_PER_KM : zone === 'E' ? easy : pace[0];
    const add = (part: Size, at: number, n: number) => {
      const s = part.s ?? ((part.m ?? 0) / 1000) * at;
      sum.s += s * n;
      if (Number.isFinite(at)) sum[strides ? 'stridesKm' : 'km'] += (s / at) * n;
    };
    add(size, own, times);
    if (rest) add(rest, rest.how === 'jog' ? easy : rest.how === 'walk' ? WALK_S_PER_KM : Infinity, times - (rest.afterLast ? 0 : 1));
  }
  return sum;
};
/** "Khởi động" / "Thả lỏng" below 4 km, "Chạy nhẹ" from 4 km; a timed part counts at the middle of the E pace. */
const partTitle = (steps: Step[], short: string, { E }: ZonePaces) =>
  steps.reduce((sum, s) => sum + (s.zone === 'E' ? (s.durationS ? s.durationS / ((E.fast + E.slow) / 2) : (s.distanceM ?? 0) / 1000) * (s.repeat ?? 1) : 0), 0) < 4 ? short : 'Chạy nhẹ';

type Row = { plan: string; session: Session; paces: ZonePaces; card: ReturnType<typeof sessionCard>; lines: Read[] };
const made = PLANS.map(([name, input]) => ({ name, input, plan: generatePlan(input) }));
const rows: Row[] = made.flatMap(({ name, input, plan }) =>
  plan.weeks.flatMap((week) =>
    week.sessions.filter((s) => s.kind !== 'race').map((session) => {
      const paces = sessionPaces({ active: { input }, vdotHistory: [] } as unknown as PlanData, week, session.date) as ZonePaces;
      const card = sessionCard(session, paces, t);
      return { plan: name, session, paces, card, lines: readParts(card.parts) };
    })));

/** How many sessions fail and the first three, each with its steps and its lines. */
const failures = (problem: (row: Row) => string | false | null | undefined) => {
  const failed = rows.flatMap((row) => {
    const what = problem(row);
    const { plan, session, card } = row;
    const shown = card.parts.map((p) => `[${p.title}] ${p.lines.map((l) => `${l.times ? `(${l.times} lượt, ${l.blockLines} dòng) ` : ''}${l.zone} ${l.text}${l.rest ? `, ${l.rest}` : ''}`).join(' + ')}`);
    return what ? [`${plan}, ${session.date}: ${what}\n  steps ${JSON.stringify(session.steps)}\n  card  ${card.title}, ${card.km}, ${card.time}: ${shown.join(' ')}`] : [];
  });
  return { failed: failed.length, first: failed.slice(0, 3) };
};
const none = { failed: 0, first: [] };

describe('the card says what core planned', () => {
  it('reads back to the same runs and rests, in the same order, the same number of times', () => {
    expect(rows.length).toBeGreaterThan(1000);
    expect(failures(({ session, lines }) => {
      const [want, got] = [stepActs(session.steps), cardActs(lines)].map((acts) => acts.join(' | '));
      return want !== got && `read as ${got}`;
    })).toEqual(none);
  });

  it('gives the time of its own lines and paces, rests included, to the nearest 5 minutes', () => {
    const minutes = (text: string) => Number(/(\d+) giờ/.exec(text)?.[1] ?? 0) * 60 + Number(/(\d+)(?: phút|$)/.exec(text)?.[1] ?? 0);
    expect(failures(({ card, lines, paces }) => {
      const ends = (card.time ?? '').replace('Khoảng ', '').split(/ ?– ?/).map(minutes);
      const own = [paces.E.fast, paces.E.slow].map((e) => follow(lines, Math.round(e)).s / 60);
      // 2.5 min of rounding, and half a second a km as the paces are shown in whole seconds.
      return [ends[0], ends[1] ?? ends[0]].some((shown, i) => Math.abs(shown - own[i]) > 2.6 + km(card.km) / 120) && `own sum ${own.map((m) => m.toFixed(1)).join(' to ')} minutes`;
    })).toEqual(none);
  });

  it('has the title, bar, advice and tags of its lines', () => {
    const NAMES: Record<string, string> = { M: 'Marathon', T: 'Threshold', I: 'Interval', R: 'Repetition' };
    expect(failures(({ session, card, lines }) => {
      const fast = lines.filter((l) => isFast(l.zone) && !l.strides);
      const zones = [...new Set(fast.map((l) => l.zone))];
      const size = (zone: string) => fast.filter((l) => l.zone === zone).reduce((sum, l) => sum + follow([{ ...l, rest: null }], 0).km, 0);
      const joined = zones.map((z) => NAMES[z]).join(' + ');
      const long = session.kind === 'long';
      const title = !zones.length ? (long ? 'Chạy dài' : 'Chạy nhẹ') : long ? `Chạy dài (${joined})` : zones.length > 1 ? joined : `${zones[0] === 'M' ? 'Pace marathon' : joined} (${zones[0]})`;
      const advice = [...(zones.length ? zones : [long ? 'long' : 'easy']), ...(lines.some((l) => l.strides) ? ['strides'] : [])];
      const tags = [...(session.optional ? ['Có thể bỏ qua'] : []), ...(session.raceSlot ? ['Có thể thay bằng một giải chạy'] : [])];
      const bar = barZone(session) ?? '';
      if (card.title !== title) return `title should be "${title}"`;
      if (zones.length ? zones.some((z) => size(z) > size(bar) + 0.05) : bar !== 'E') return `bar ${bar}`;
      if (adviceKeys(session).join() !== advice.join()) return `advice ${adviceKeys(session).join()}, lines ask for ${advice.join()}`;
      return card.tags.join() !== tags.join() && `tags ${card.tags.join()}`;
    })).toEqual(none);
  });

  it('is spoken with the same numbers as it is written', () => {
    const numbers = (text: string) => (text.match(/\d+/g) ?? []).map(Number).join(' ');
    expect(failures(({ card }) =>
      card.parts.flatMap((p) => p.lines).map((l) => [numbers([l.text, l.rest, l.pace?.replaceAll(':00', '')].join(' ')), numbers(spokenLine(l, t))]).filter(([a, b]) => a !== b).map((pair) => pair.join(' / '))[0],
    )).toEqual(none);
  });

  it('is never spoken with "0 giây", at any VDOT', () => {
    const steps: Step[] = (['E', 'M', 'T', 'I', 'R'] as const).map((zone) => ({ zone, distanceM: 1000 }));
    const said = Array.from({ length: 401 }, (_, i) => 30 + i / 10).flatMap((vdot) =>
      sessionLines({ date: '2027-01-04', kind: 'quality', steps }, pacesForVdot(vdot), t).map((l) => `VDOT ${vdot}: ${spokenLine(l, t)}`).filter((text) => /\D0 giây/.test(text)));
    expect({ failed: said.length, first: said.slice(0, 3) }).toEqual(none);
  });
});

describe('easy running before and after the fast part has its own title (spec 6)', () => {
  const fastEnds = ({ session: { kind, steps } }: Row) =>
    (kind === 'quality' || kind === 'long') && steps.some((s) => isFast(s.zone) && s.distanceM) ? [steps.findIndex((s) => isFast(s.zone)), steps.findLastIndex((s) => isFast(s.zone))] : null;

  it('"Khởi động" / "Thả lỏng" below 4 km, "Chạy nhẹ" from 4 km, a timed part at the middle of the E pace', () => {
    expect(failures((row) => {
      const ends = fastEnds(row);
      const { session: { steps }, lines, paces } = row;
      if (!ends) return lines.some((l) => l.part !== null) && 'a title without a fast part';
      const [before, after] = [steps.slice(0, ends[0]), steps.slice(ends[1] + 1)];
      const want = [before.length > 0 && partTitle(before, 'Khởi động', paces), after.length > 0 && partTitle(after, 'Thả lỏng', paces)];
      // An end inside a repeated block is the next test's.
      const wrong = [lines[0].part, lines[lines.length - 1].part].filter((got, i) => want[i] && got !== 'Phần chính' && got !== want[i]);
      return wrong.length > 0 && `should be ${want.join(' … ')}`;
    })).toEqual(none);
  });

  it('is not drawn inside a repeated block of the main part', () => {
    expect(failures((row) => {
      const ends = fastEnds(row);
      const { session: { steps }, lines } = row;
      return ends && ((ends[0] > 0 && lines[0].part === 'Phần chính' && 'no title before the fast part') || (ends[1] < steps.length - 1 && lines[lines.length - 1].part === 'Phần chính' && 'no title after the fast part'));
    })).toEqual(none);
  });
});

/** Strides count 0 km on purpose (core `stepKm`), so they are left out here. */
describe('a runner who follows the lines runs the km of the card', () => {
  const HALF_SHOWN = 0.0501; // the card shows one decimal
  const over = ({ card, lines, paces }: Row) => follow(lines, Math.round(paces.E.slow)).km - km(card.km);
  const has = (how: string) => ({ lines }: Row) => lines.some((l) => l.rest?.how === how && l.rest.s !== undefined);

  it('shows the km of core', () => {
    expect(failures(({ session, card }) => Math.abs(sessionKm(session) - km(card.km)) > HALF_SHOWN && `core has ${sessionKm(session)} km`)).toEqual(none);
  });
  it('when every size is a distance: the distances on the card add up to its km', () => {
    expect(failures((row) => {
      const byDistance = row.lines.every((l) => l.strides || (l.size.m !== undefined && !(l.rest?.how !== 'rest' && l.rest?.s)));
      return byDistance && Math.abs(over(row)) > HALF_SHOWN && `the lines add up to ${(km(row.card.km) + over(row)).toFixed(1)} km`;
    })).toEqual(none);
  });
  // The book counts them: its printed totals include the jogs (Tables 14.3, 14.4, 14.9).
  it('with jogs by time between the reps', () => {
    expect(failures((row) => has('jog')(row) && over(row) > 0.3 && `the lines are ${(km(row.card.km) + over(row)).toFixed(1)} km at the slow end of E`)).toEqual(none);
  });
  // Spec 7.3: "km is an estimate, each piece at its own zone's pace (E at the slow end, walk at 6 km/h)".
  it('with walks between the reps', () => {
    expect(failures((row) => has('walk')(row) && over(row) > 0.3 && `the lines are ${(km(row.card.km) + over(row)).toFixed(1)} km with the walks at 6 km/h`)).toEqual(none);
  });
});

describe.each(made)('the screens agree on the size of $name', ({ input, plan }) => {
  const weeks = planWeeks(plan, plan.raceDate, t);
  const dayKm = weeks.map((w) => w.days.filter((d) => d.session?.zone).map((d) => km(d.session?.km ?? ''))); // no zone = the race
  const totals = weeks.map((w) => Number(/\d+/.exec(w.total)?.[0] ?? 0));
  const peak = Math.max(...totals);
  const longest = Math.max(...dayKm.flat());

  it('summary, review and choice name the weeks, highest week and longest run of the week cards', () => {
    expect(planSummary({ input, plan }, t).volume).toBe(`${weeks.length} tuần lịch · cao nhất ${peak} km/tuần`);
    const checked = { plan, goal: { label: 'achievable' }, minimums: { warn: [] } } as unknown as Parameters<typeof reviewView>[0];
    const longText = String(longest).replace('.', ',');
    expect(reviewView(checked, t).summary).toBe(`${weeks.length} tuần lịch · cao nhất ${peak} km/tuần · chạy dài nhất ${longText} km`);
    if (input.goal === 'HM') return;
    const offer = planOptions(suggestFmPlan(input), input, t).find((o) => o.id === plan.fmPlan);
    if (offer) expect(offer.size).toEqual([expect.stringMatching(new RegExp(`tuần cao nhất ${peak} km$`)), `Bài dài nhất ${longText} km`]);
  });

  it('a week total is its day rows to the nearest whole km', () => {
    dayKm.forEach((days, i) => {
      const under = days.reduce((a, b) => a + b, 0) - totals[i];
      expect(Math.abs(under)).toBeLessThan(0.5 + 0.05 * days.length + 1e-6);
    });
  });
});
