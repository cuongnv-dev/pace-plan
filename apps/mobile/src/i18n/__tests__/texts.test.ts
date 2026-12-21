import {
  addDays, completeLongestRun, FM_2Q, FM_CYCLE4, FM_CYCLE5, FM_FINAL12, FM_FINAL18, generatePlan, HM_SESSIONS, LONG_RUN, MINIMUMS, pacesForVdot,
  parseKm, QUALITY_LIMITS, RESULT_AGE, SESSION_TEMPLATES, suggestFmPlan, VDOT_UPDATE, type Plan, type PlanInput, type RunsPerWeek, type Session, type Step, type Week,
} from '@paceplan/core';
import ts from 'typescript';

import { formatDurationInput } from '@/components/ResultForm/resultForm.logic';
import { CONTACT } from '@/content/contact';
import { PAGES } from '@/content/pages';

import { formatMinutes } from '../formatMinutes';
import vi from '../vi';

type Tree = { [key: string]: string | Tree };
const flat = (tree: Tree, prefix = ''): [key: string, text: string][] =>
  Object.entries(tree).flatMap(([key, value]) => (typeof value === 'string' ? [[prefix + key, value] as [string, string]] : flat(value, `${prefix}${key}.`)));

const UI = flat(vi);
// The licenses are other people's texts, kept as they ship.
const PAGE_TEXTS = Object.entries(PAGES)
  .filter(([name]) => name !== 'licenses')
  .flatMap(([name, { title, sections }]): [string, string][] => [
    [`${name}.title`, title],
    ...sections.flatMap(({ heading, body }, i): [string, string][] => [[`${name}[${i}].heading`, heading], [`${name}[${i}].body`, body]]),
  ]);
const ALL = [...UI, ...PAGE_TEXTS];
const breaking = (isBad: (text: string) => boolean) => ALL.filter(([, text]) => isBad(text));

/** The body of a page section by its heading. */
const section = (page: keyof typeof PAGES, heading: string): string => {
  const found = PAGES[page].sections.find((s) => s.heading === heading);
  if (!found) throw new Error(`No section "${heading}" in ${page}`);
  return found.body;
};

describe('every text', () => {
  it('is read by these tests', () => {
    expect(UI.length).toBeGreaterThan(300);
    expect(PAGE_TEXTS.length).toBeGreaterThan(60);
  });

  it('has no space at the start or end of a line and no double space', () => {
    expect(breaking((text) => text.split('\n').some((line) => line !== line.trim() || /\s{2}/.test(line)))).toEqual([]);
  });

  it('is in Unicode NFC', () => {
    expect(breaking((text) => text !== text.normalize('NFC'))).toEqual([]);
  });

  it('has nothing left to fill in', () => {
    expect(breaking((text) => text.includes('[chưa điền]'))).toEqual([]);
  });

  it('writes an ellipsis as one character, not three dots', () => {
    expect(breaking((text) => text.includes('...'))).toEqual([]);
  });

  it('is not empty, but for the heading of the only section of "about"', () => {
    expect(breaking((text) => !text).map(([key]) => key)).toEqual(['about[0].heading']);
  });

  it('has well-formed {{params}}, and none in the pages, which are shown as they are', () => {
    expect(UI.filter(([, text]) => /[{}]/.test(text.replace(/\{\{\w+\}\}/g, '')))).toEqual([]);
    expect(PAGE_TEXTS.filter(([, text]) => /[{}]/.test(text))).toEqual([]);
  });
});

/**
 * Every t() call of the app with the keys it can ask for and the params it gives. The compiler reads the keys, so one built
 * from a variable (`errors.${code}`) counts as every key its type allows, without a list to keep up to date.
 */
function translationCalls(): { at: string; keys: string[]; params: string[] }[] {
  const root = ts.sys.getCurrentDirectory(); // the app root, where jest runs
  const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile('tsconfig.json', ts.sys.readFile).config, ts.sys, root);
  const files = ts.sys.readDirectory('src', ['.ts', '.tsx'], ['**/__tests__/**', '**/__mocks__/**']);
  const program = ts.createProgram([...files, ...ts.sys.readDirectory('.', ['.d.ts'], ['node_modules', 'src'], ['*.d.ts', '.expo/types/**/*.d.ts'])], { ...options, noEmit: true });
  const checker = program.getTypeChecker();
  const parts = (type: ts.Type) => (type.isUnion() ? type.types : [type]);
  const calls: ReturnType<typeof translationCalls> = [];
  const visit = (node: ts.Node, file: ts.SourceFile) => {
    if (ts.isCallExpression(node) && /^(t|i18n\.t)$/.test(node.expression.getText(file))) {
      const [key, params] = node.arguments;
      calls.push({
        at: `${file.fileName.slice(file.fileName.indexOf('src/'))}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`,
        keys: parts(checker.getTypeAtLocation(key)).map((type) => (type.isStringLiteral() ? type.value : `not a known key: ${key.getText(file)}`)),
        params: params ? parts(checker.getTypeAtLocation(params)).flatMap((type) => checker.getPropertiesOfType(type).map((p) => p.name)) : [],
      });
    }
    ts.forEachChild(node, (child) => visit(child, file));
  };
  for (const file of program.getSourceFiles()) if (!file.isDeclarationFile && files.some((f) => file.fileName.endsWith(f))) visit(file, file);
  return calls;
}

describe('the keys of vi.ts', () => {
  let calls: ReturnType<typeof translationCalls>;
  beforeAll(() => {
    calls = translationCalls();
  }, 60_000);

  it('are the only keys the app asks for', () => {
    const known = new Set(UI.map(([key]) => key));
    expect(calls.length).toBeGreaterThan(250);
    expect(calls.flatMap(({ at, keys }) => keys.filter((key) => !known.has(key)).map((key) => [at, key]))).toEqual([]);
  });

  it('are all used', () => {
    const used = new Set(calls.flatMap(({ keys }) => keys));
    expect(UI.map(([key]) => key).filter((key) => !used.has(key))).toEqual([]);
  });

  it('get each of their {{params}} from every caller', () => {
    const missing = UI.flatMap(([key, text]) =>
      calls.filter(({ keys }) => keys.includes(key)).flatMap(({ at, params }) =>
        [...text.matchAll(/\{\{(\w+)\}\}/g)].filter(([, param]) => !params.includes(param)).map(([, param]) => [at, key, param])));
    expect(missing).toEqual([]);
  });
});

// Plans of ordinary runners, for the texts that say what a plan holds.
type Sample = { name: string; plan: Plan; vdot: number };
const TODAY = '2026-12-21';
const samples: Sample[] = [30, 40, 50, 60].flatMap((vdot) => [12, 18, 26].flatMap((weeks) => [48, 70, 130].flatMap((km) => {
  const input: PlanInput = {
    goal: 'HM', today: TODAY, raceDate: addDays(TODAY, weeks * 7), goalTimeS: 7200, runsPerWeek: 5 as RunsPerWeek, longRunDay: 6, currentKmPerWeek: km,
    longestRunKm: 18, vdot, fastWorkouts6w: true, consistentWeeks: '6+',
  };
  const fm = completeLongestRun({ ...input, goal: 'FM', goalTimeS: 16200, longestRunKm: 25 });
  const name = `VDOT ${vdot}, ${weeks} weeks, ${km} km`;
  return [
    { name: `HM, ${name}`, plan: generatePlan(input), vdot },
    ...suggestFmPlan(fm).offered.map(({ id }) => ({ name: `${id}, ${name}`, plan: generatePlan({ ...fm, fmPlan: id }), vdot })),
  ];
})));
const eachSession = <T,>(pick: (session: Session, week: Week, sample: Sample) => T[]): T[] =>
  samples.flatMap((sample) => sample.plan.weeks.flatMap((week) => week.sessions.flatMap((session) => pick(session, week, sample))));
/** Minutes of one rep at the slow end of its pace. */
const minutesOf = ({ zone, distanceM = 0, durationS }: Step, vdot: number): number => {
  const paces = pacesForVdot(vdot);
  const secPerKm = zone === 'E' ? paces.E.slow : zone === 'W' || zone === 'race' ? 0 : paces[zone];
  return (durationS ?? (distanceM / 1000) * secPerKm) / 60;
};
const isStrides = ({ zone, distanceM }: Step) => zone === 'R' && !distanceM;

describe('facts in the texts', () => {
  it('samples every plan the app can make', () => {
    expect(new Set(samples.map(({ plan }) => plan.fmPlan ?? plan.goal))).toEqual(new Set(['HM', ...Object.keys(vi.planChoice.plans)]));
  });

  it('a VDOT rises after 3 weeks, by 2 points at most', () => {
    expect(section('help', 'Khi nào nên cập nhật VDOT?')).toContain(
      `sau ít nhất ${VDOT_UPDATE.minDaysBeforeRaise / 7} tuần, mỗi lần nhiều nhất ${VDOT_UPDATE.maxRaise} điểm`,
    );
  });

  it('a result is old after 6 and 12 weeks', () => {
    for (const { resultAging, resultStale } of [vi.warnings, vi.createPlan]) {
      expect(resultAging).toContain(`hơn ${RESULT_AGE.warnAfterDays / 7} tuần`);
      expect(resultStale).toContain(`hơn ${RESULT_AGE.staleAfterDays / 7} tuần`);
    }
  });

  it('the long runs of the method page have the limits of core', () => {
    const text = section('method', 'Những bài rất dài');
    expect(text).toContain(`không quá ${formatMinutes(LONG_RUN.maxMinutes)}`);
    expect(text).toContain(`Với half marathon là ${formatMinutes(LONG_RUN.hm.maxMinutes)}, kể từ khi hết giai đoạn chạy nhẹ`);
  });

  it('no long run of E alone in a plan passes the time the method page gives', () => {
    const over = eachSession((session, week, { name, plan, vdot }) => {
      const max = plan.goal === 'FM' ? LONG_RUN.maxMinutes : week.phase === 'I' ? LONG_RUN.hm.phaseIMaxMinutes : LONG_RUN.hm.maxMinutes;
      const running = session.steps.filter((step) => !isStrides(step));
      const minutes = running.reduce((sum, step) => sum + minutesOf(step, week.vdot ?? vdot), 0);
      const onlyEasy = running.every(({ zone }) => zone === 'E' || zone === 'W');
      return session.kind === 'long' && onlyEasy && minutes > max + 0.05 ? [`${name}, ${session.date}: ${minutes.toFixed(1)} min`] : [];
    });
    expect(over).toEqual([]);
  });

  it('an I rep usually takes 3–5 minutes', () => {
    expect(vi.zones.I.purpose).toContain('mỗi lần thường 3–5 phút');
    expect(section('help', 'E, M, T, I, R là gì?')).toContain('I là các đoạn nhanh, thường 3–5 phút');
    const reps = eachSession((session, week, { plan, vdot }) =>
      session.steps.filter(({ zone }) => zone === 'I').flatMap((step) =>
        Array.from({ length: step.repeat ?? 1 }, () => ({ runner: `${plan.fmPlan ?? plan.goal}, VDOT ${vdot}`, minutes: minutesOf(step, week.vdot ?? vdot) }))));
    const share = (runner: string) => {
      const own = reps.filter((rep) => rep.runner === runner);
      // A quarter minute of play: the text speaks in whole minutes. The book prints reps of 2 minutes and of a mile too (A54).
      return own.filter(({ minutes }) => minutes >= 2.75 && minutes <= 5.25).length / own.length;
    };
    const runners = [...new Set(reps.map(({ runner }) => runner))];
    expect(new Set(runners.map((runner) => runner.split(',')[0]))).toEqual(new Set(['HM', '2Q', 'cycle4', 'cycle5', 'final12', 'final18Time']));
    // For most reps of every plan, but for the slowest runners: their 5-week cycle has 2.4-min reps, Final 12 miles of 6 minutes, HM many of 2 minutes.
    expect(runners.filter((runner) => share(runner) <= 0.5).sort()).toEqual(['HM, VDOT 30', 'cycle5, VDOT 30', 'final12, VDOT 30']);
  });

  it('strides take 10–20 seconds in every plan', () => {
    expect(vi.session.advice.strides.text).toContain('10–20 giây');
    const seconds = eachSession((session) => session.steps.filter(isStrides).map(({ durationS = 0 }) => durationS));
    expect([...new Set(seconds)].sort()).toEqual([HM_SESSIONS.stridesS, SESSION_TEMPLATES.strides.durationS]); // 15 s HM, 20 s FM
    expect(seconds.filter((s) => s < 10 || s > 20)).toEqual([]);
  });

  it('a warned M run is longer than the time the warning gives (A16)', () => {
    expect(vi.planReview.warning.mOverCap).toContain(`dài hơn ${QUALITY_LIMITS.M.maxMinutes} phút`);
    const warned = samples.filter(({ plan }) => plan.warnings?.includes('mOverCap'));
    expect(warned.length).toBeGreaterThan(0);
    for (const { name, plan, vdot } of warned) {
      const longest = Math.max(...plan.weeks.flatMap((week) => week.sessions.map((session) =>
        session.steps.filter(({ zone }) => zone === 'M').reduce((sum, step) => sum + (step.repeat ?? 1) * minutesOf(step, week.vdot ?? vdot), 0))));
      expect([name, longest > QUALITY_LIMITS.M.maxMinutes]).toEqual([name, true]);
    }
  });

  it('there are six marathon plans, Final 18 in km or minutes being one', () => {
    expect(section('method', 'Các giai đoạn của giáo án')).toContain('Giáo án marathon có sáu kiểu');
    expect(Object.keys(vi.planChoice.plans).filter((id) => id !== 'final18Time')).toHaveLength(6);
  });

  it('only 2Q and the 4-week cycle start at a slower pace, and get faster', () => {
    expect(section('method', 'Tập đúng sức, đúng mục đích')).toContain(
      `Giáo án "${vi.planChoice.plans['2Q'].name}" và "${vi.planChoice.plans.cycle4.name}" bắt đầu với pace chậm hơn`,
    );
    const slowStart = samples.filter(({ plan, vdot }) => plan.weeks.some((week) => (week.vdot ?? vdot) < vdot));
    expect(new Set(slowStart.map(({ plan }) => plan.fmPlan))).toEqual(new Set(['2Q', 'cycle4']));
    for (const { offsets } of [{ offsets: FM_2Q.vdotOffset }, { offsets: FM_CYCLE4.vdotOffset }]) {
      const values = offsets.map(([, offset]) => offset);
      expect(values).toEqual([...values].sort((a, b) => a - b));
    }
  });

  it('the plan names hold their length, and the 4-week cycle its easy week', () => {
    const { plans } = vi.planChoice;
    expect(plans.final18.name).toMatch(new RegExp(`^${FM_FINAL18.nativeWeeks} tuần cuối`));
    expect(plans.final18Time.name).toMatch(new RegExp(`^${FM_FINAL18.nativeWeeks} tuần cuối`));
    expect(plans.final12.name).toBe(`${FM_FINAL12.nativeWeeks} tuần cuối`);
    expect(plans.cycle5.name).toBe(`Chu kỳ ${FM_CYCLE5.longDay.length} tuần`);
    expect(plans.cycle4).toMatchObject({ name: 'Chu kỳ 4 tuần', description: expect.stringContaining('Ba tuần có bài chính, rồi một tuần chỉ chạy nhẹ') });
    FM_CYCLE4.noQWeeks.slice(1).forEach((week, i) => expect(FM_CYCLE4.noQWeeks[i] - week).toBe(4));
  });

  it('the profile and the choice screen ask about the 6 weeks core looks at', () => {
    const weeks = LONG_RUN.recentDays / 7;
    for (const text of [vi.profile.km, vi.profile.longest, vi.profile.fastWorkouts, vi.planChoice.reason.newRunner, vi.planChoice.notMain.noFast])
      expect(text).toContain(`${weeks} tuần qua`);
  });

  it('the warnings name the run counts of core', () => {
    expect(vi.planReview.warning.threeRuns).toContain(`${MINIMUMS.FM.warnRuns} buổi mỗi tuần`);
    expect(vi.planReview.warning.hmFewRuns).toContain(`từ ${MINIMUMS.HM.fewRunsBelow} buổi mỗi tuần`);
  });

  it('typing the digits of an example gives the time it promises', () => {
    const examples = ALL.flatMap(([key, text]) => [...text.matchAll(/(\d{3,6}) thành ([\d:]+)/g)].map(([, typed, shown]) => ({ key, typed, shown })));
    expect(examples).toHaveLength(5);
    for (const { key, typed, shown } of examples)
      expect([key, [...typed].reduce((text, digit) => formatDurationInput(text + digit, text), '')]).toEqual([key, shown]);
    for (const text of [vi.form.customKmHint, vi.errors.distanceInvalid]) expect(parseKm(/[\d,]+$/.exec(text)?.[0] ?? '')).toBe(21_100);
  });

  it('the heat advice of a session and of the health page is the same', () => {
    expect(section('health', 'Trời nóng')).toContain(vi.session.heatNote);
    expect(vi.session.heatNote).toContain('28°C');
  });

  it('the pages call screens, labels and places by the names the app shows', () => {
    const connection = `${vi.tabs.profile} > ${vi.appleHealth.title}`;
    expect(section('help', 'Ứng dụng có lấy buổi chạy từ đồng hồ không?')).toContain(connection);
    expect(section('privacy', 'Quyền của bạn')).toContain(connection);
    expect(section('privacy', 'Dữ liệu chúng tôi lưu')).toContain(`"${vi.newResult.badConditions}"`);
    expect(section('terms', 'Trách nhiệm của bạn')).toContain(PAGES.health.title);
    expect(vi.appleHealth.consent).toContain(`tại ${CONTACT.serverRegion}`);
    expect(section('privacy', 'Lưu ở đâu')).toContain(`tại ${CONTACT.serverRegion}`);
  });
});
