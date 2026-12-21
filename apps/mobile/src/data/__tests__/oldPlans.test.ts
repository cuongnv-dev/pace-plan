// Plans stay in the database for up to 26 weeks, so the app must read what its earlier versions stored. The rows below are
// frozen: copied from what those versions made, never generated again and never changed to fit today's core.
import { pacesForVdot } from '@paceplan/core';

import { sessionCard, type SessionLine } from '@/components';
import i18n from '@/i18n';

import { fromPlanRows } from '../planRows.logic';
import { planSummary } from '../planSummary.logic';
import { sessionOn } from '../planWeeks.logic';
import { sessionPaces } from '../sessionPaces.logic';
import { planData } from '../testData';

const t = i18n.t.bind(i18n);
type PlanRow = Parameters<typeof fromPlanRows>[0];
type SessionRows = Parameters<typeof fromPlanRows>[1];

/** The stored rows as loadPlanData reads them, at the plan's VDOT or a later one. */
const open = (json: { plan: unknown; sessions: unknown }, vdot?: number) => {
  const row = json.plan as PlanRow;
  const plan = fromPlanRows(row, json.sessions as SessionRows);
  const vdotHistory = [{ id: 1, vdot: vdot ?? row.input.vdot, appliedOn: row.input.today, result: null }];
  const active = { id: 1, input: row.input, plan, sessionIds: {} };
  return { name: planSummary(active, t).name, plan, data: planData({ vdotHistory, active }) };
};
const card = (opened: ReturnType<typeof open>, date: string) => {
  const found = sessionOn(opened.plan, date);
  const paces = found && sessionPaces(opened.data, found.week, date);
  if (!paces) throw new Error(`no session on ${date}`);
  const shown = sessionCard(found.session, paces, t);
  const line = ({ zone, text, rest }: SessionLine) => [zone, text, ...(rest ? [rest] : [])].join(' | ');
  return { paces, title: shown.title, km: shown.km, time: shown.time, tags: shown.tags, lines: shown.parts.flatMap((p) => p.lines.map(line)) };
};

/** Core at ce2e69d (15 December): steps have no `recovery`, the input still has `canRun5k` and names no marathon plan. */
const beforeRecovery = {
  plan: {
    input: {
      goal: 'FM', today: '2026-12-21', raceDate: '2027-05-09', goalTimeS: 13800, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 48, longestRunKm: 18,
      vdot: 45, consistentWeeks: '6+', fastWorkouts6w: true, longestRunMin: 110, canRun5k: true,
    },
    weeks: [{ index: 4, phase: 'II', start: '2027-01-10', days: 7, km: 48, recovery: false, taper: false, vdot: 43, optionalDates: ['2027-01-10'] }],
    peak_km: 68,
    max_long_run_km: 18,
  },
  sessions: [
    {
      week_index: 4, session_date: '2027-01-13', kind: 'quality',
      steps: [
        { zone: 'E', distanceM: 9700 }, { zone: 'I', durationS: 180, distanceM: 678, repeat: 2, recoveryS: 120 },
        { zone: 'R', durationS: 60, distanceM: 245, repeat: 4, recoveryS: 120 }, { zone: 'E', distanceM: 3200 },
      ],
    },
    {
      week_index: 4, session_date: '2027-01-10', kind: 'quality',
      steps: [
        { zone: 'E', distanceM: 3200 }, { zone: 'T', distanceM: 2400, repeat: 2, recoveryS: 120 }, { zone: 'E', durationS: 2400, distanceM: 6500 },
        { zone: 'E', distanceM: 1600 },
      ],
    },
  ],
};

/** Core at 7341a93 (19 December): half marathon cells cut to the week, so a single rep can keep the rest of the dropped ones. */
const cutCells = {
  plan: {
    input: {
      goal: 'HM', today: '2026-12-21', raceDate: '2027-05-09', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 48, longestRunKm: 18,
      vdot: 45, consistentWeeks: '6+',
    },
    weeks: [
      { index: 11, phase: 'III', start: '2027-03-01', days: 7, km: 56, recovery: false, taper: false },
      { index: 17, phase: 'IV', start: '2027-04-12', days: 7, km: 56, recovery: false, taper: false },
    ],
    peak_km: 56,
    max_long_run_km: 14,
  },
  sessions: [
    {
      week_index: 11, session_date: '2027-03-04', kind: 'quality',
      steps: [
        { zone: 'E', distanceM: 2000 }, { zone: 'T', distanceM: 3200, repeat: 1, recoveryS: 120, recovery: 'rest' }, { zone: 'E', distanceM: 2000 },
      ],
    },
    {
      week_index: 17, session_date: '2027-04-13', kind: 'quality',
      steps: [
        { zone: 'E', distanceM: 2000 }, { zone: 'T', distanceM: 1079, repeat: 3, recoveryS: 60, recovery: 'rest', durationS: 300 },
        { zone: 'I', distanceM: 703, repeat: 3, recoveryS: 120, recovery: 'jog', durationS: 180 }, { zone: 'R', distanceM: 400, repeat: 3, recoveryM: 400 },
        { zone: 'E', distanceM: 2000 },
      ],
    },
  ],
};

/** Core at dbcee63 (19 December): the Basic plan before a walk after the last rep became a step of its own. */
const basic = {
  plan: {
    input: { ...beforeRecovery.plan.input, canRun5k: undefined, fmPlan: 'basic' },
    weeks: [{ index: 8, phase: 'II', start: '2027-02-07', days: 7, km: 33, recovery: false, taper: false, vdot: 45 }],
    peak_km: 53,
    max_long_run_km: 23,
  },
  sessions: [
    {
      week_index: 8, session_date: '2027-02-08', kind: 'quality',
      steps: [
        { zone: 'E', durationS: 300, distanceM: 827 }, { zone: 'W', durationS: 180, distanceM: 300 },
        { zone: 'T', durationS: 180, distanceM: 647, repeat: 5, recoveryS: 120, recovery: 'walk' },
        { zone: 'R', durationS: 20, repeat: 10, recoveryS: 60, recovery: 'rest' },
      ],
    },
  ],
};

describe('plans stored by earlier versions', () => {
  it('a rest of unknown kind is only called a rest, and a plan without a marathon plan id is 2Q', () => {
    const opened = open(beforeRecovery);
    expect(opened.name).toBe('Marathon · Hai buổi chính mỗi tuần');
    expect(card(opened, '2027-01-13')).toMatchObject({
      title: 'Interval + Repetition',
      km: '15,2 km',
      tags: [],
      lines: ['E | 9,7 km', 'I | 2 × 3 phút | Nghỉ 2 phút sau mỗi lần', 'R | 4 × 1 phút | Nghỉ 2 phút giữa các lần', 'E | 3,2 km'],
    });
    expect(card(opened, '2027-01-10')).toMatchObject({
      tags: ['Có thể bỏ qua'],
      lines: ['E | 3,2 km', 'T | 2 × 2,4 km | Nghỉ 2 phút giữa các lần', 'E | 40 phút', 'E | 1,6 km'],
    });
  });

  it('the paces keep the distance of the block from the VDOT of the plan, also after a correction', () => {
    expect(card(open(beforeRecovery), '2027-01-13').paces).toEqual(pacesForVdot(43));
    expect(card(open(beforeRecovery, 41), '2027-01-13').paces).toEqual(pacesForVdot(39));
    expect(card(open(cutCells, 41), '2027-03-04').paces).toEqual(pacesForVdot(41));
  });

  it('no rest before the cool-down, and one after each rep when more fast running follows', () => {
    const opened = open(cutCells);
    expect(opened.name).toBe('Half marathon');
    expect(card(opened, '2027-03-04')).toMatchObject({ title: 'Threshold (T)', km: '7,2 km', lines: ['E | 2 km', 'T | 3,2 km', 'E | 2 km'] });
    expect(card(opened, '2027-04-13').lines).toEqual([
      'E | 2 km',
      'T | 3 × 5 phút | Nghỉ hoàn toàn 1 phút sau mỗi lần',
      'I | 3 × 3 phút | Chạy nhẹ 2 phút sau mỗi lần',
      'R | 3 × 400 m | Chạy nhẹ 400 m giữa các lần',
      'E | 2 km',
    ]);
  });

  it('a Basic plan keeps its walks, and the time counts each of them once', () => {
    expect(card(open(basic), '2027-02-08')).toMatchObject({
      title: 'Threshold (T)',
      // 5 + 3 + 5 × (3 + 2) + 10 × 20 s + 9 × 1 = 45 min 20 s
      time: 'Khoảng 45 phút',
      lines: ['E | 5 phút', 'W | 3 phút', 'T | 5 × 3 phút | Đi bộ 2 phút sau mỗi lần', 'R | 10 × 20 giây | Nghỉ hoàn toàn 1 phút giữa các lần'],
    });
  });
});
