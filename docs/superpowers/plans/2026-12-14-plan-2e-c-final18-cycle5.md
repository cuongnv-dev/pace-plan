# Plan 2e-c: FM Final 18 (km and time, Tables 14.7 and 14.8) and 5-week cycle (Table 14.5) Implementation Plan

**Replaced later (spec 7.3 is right):** the cuts of printed sessions by Plan 2f (owner 2026-12-20); by `2026-12-21-test-question-decisions.md`: the session days of Final 18 (question 2: printed order, the first on the long-run day), its week km by time (question 8), the warm-up of M + T (question 12) and the 15 min of I (question 13).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Three more FM programs: Final 18 by km (one Q on day 4–5 plus an L or M day), Final 18 by time (minutes per zone), and the repeatable 5-week cycle.

**Architecture:** Final 18 is not 2Q-shaped (1–2 sessions per week, printed order, no bands). It gets its own week builder, `fm/final18.ts`, which reuses the 2e-a pieces: `fmCalendar`, `fmSession` (cells), the race-week builder, E fill and strides. The time variant adds pieces by minutes and the "T 40" / "TIR 15-10-5" notations. `fm/cycle5.ts` sizes sessions from the zone limits with `qualitySession` (kept in 2e-a) and ends with 2Q weeks 3–1.

**Tech Stack:** TypeScript strict, Vitest.

**Spec:** `docs/spec.md` 7.3; overview and D1–D19: `docs/superpowers/plans/2026-12-14-plan-2e-fm-book.md` (week patterns of Final 18 and 5-week); book data: `docs/research/book-notes/ch14-summary.md` sections 2.4, 2.5, 2.6.

**Depends on:** 2e-a (and 2e-b's km pieces, `Piece { z, km }`).

## Global Constraints

Same as 2e-a: thresholds in `rules.ts` with labels; cells as numbers with page labels (D11); no schema change; `npm test`, `npm run typecheck`, `npm run lint` green; no agent commit.

## Decisions this plan applies

| Topic | Rule |
| --- | --- |
| Final 18 km fractions | wk 1…17 (from the start): .8 .9 .8 .9 1 .8 1 .9 .9 .8 .9 .8 1 .9 .8 .7 .65 (overview: "0.6–0.7" → 0.65). Week 18 = race week by minutes. |
| Final 18 P | P = the staircase level of week 17 (as 2Q). Book assumes ≥ 125 km/week and 2 h continuous; the core does not block (D9), 2e-e only suggests it then. |
| Final 18 session days | Sessions keep the printed order. The first session goes on the long-run day when it is L or M (or starts with M), otherwise on day 4 (long-run day + 3); a second session takes the other slot. So two T sessions (wk 4, 10) sit on day 4 and the long-run day. [DANIELS p357–358, p364] |
| Final 18 ranges | Upper value: "25–30 km" → 30, "15–18 km M" → 18, "30–35 km" → 35; long runs still cut to the long-run cap and 150 min (D2). |
| Final 18 typos | wk 18 "400 min E" → 50 min (D15). wk 2 has 6 printed rows: the 7th day is E. |
| Race slot | wk 3 T session (km table) and time wk 6 "T race to 25K", wk 15 "I race 5–10K": normal sessions with `raceSlot: true` (spec 7.3 "may be replaced by a race"). Time wk 6 → "T 40"; wk 15 → "I 20" (CHOSEN: the book says "your favourite workout" when no race; I take a plain T / I session of the week's usual size). |
| Final 18 time | Week km = `levelAt(week)` (no fraction printed). Zone caps do not apply (D19); the T 20-min continuous rule still splits blocks (D13). M run over the M cap → warning `mOverCap` on the plan, not a violation. |
| Time notation | "T 40" = 40 min T as 4 × 10 min, 2 min rest. "TL a-b" = T a (as T a) + b min E. "TIR a-b-c" = T a as 5-min reps (1 min rest), 1 min rest, I b as 2-min reps (2 min jog), R c as 1-min reps (2 min jog). "MT a-b" = M a min + T b as 5-min reps (1 min rest). "ME a-b" = M a + E b. "EM a-b" = E a + M b (D18). "T 20-20-10-10" = T blocks of those minutes, 2 min rest. L a–b → b min, ≤ 150. [DANIELS p369] |
| Warm-up | Time cells T / TIR / TL / MT start with 10 min E (book: "warm up before T"); E, L, M, ME, EM need none [DANIELS p369]. Km cells print their own E pieces. |
| 5-week shape | Long-run day: L, M, L, M, L for cycle weeks 1–5; long-run day + 3: T; + 4: R, R, I, R, I + R; strides on + 1 and + 6. [DANIELS p355–356] |
| 5-week sizes | P fraction 1.0 (book prints none): week km = `levelAt`. L = `longRunKm(FM)`. M = `zoneLimitKm('M')`. T, I, R = `qualitySession` at their caps; I + R halves each. |
| 5-week fitting | Cycles counted back from the race: book week w ≥ 4 → cycle week `((w − 4) mod 5)` mapped so week 4 is cycle week 5; weeks 3–1 = 2Q weeks 3–1 for the 2Q band of P (overview "last 3 weeks use 2Q's weeks 3–1"), no strides; final L 90 min (race week day 7 already 90 min in 2Q). VDOT_now throughout (book gives no offset for 5-week; CHOSEN). |

## Review Focus

1. **Final 18 at 60 km (below the book's 125 km):** long runs 30–35 km are cut to 30% / 150 min; the M 18–20 km runs cut to the M cap; plan valid. Test in Task 2.
2. **Final 18 long-run day = Saturday, race Sunday:** day 4 = Tuesday; no Q the day before an L. Test in Task 2.
3. **Final 18 time at a slow VDOT (30):** 150 min L and 80 min M keep their minutes; plan valid; `mOverCap` warning only where M km > 29. Test in Task 3.
4. **5-week with 13 weeks:** cycle weeks line up so book week 4 is cycle week 5; weeks 3–1 are 2Q. Test in Task 4.
5. **5-week with 3 runs:** T, R/I and L on three days, no E day left: still valid (one session per day). Test in Task 4.

---

### Task 1: Final 18 data (km and time)

**Files:**
- Create: `packages/core/src/plan/fm/final18Tables.ts`
- Modify: `packages/core/src/plan/fm/tables.ts` (`Piece` gains `{ z: 'E' | 'M' | 'L'; min: number }`, `{ tMin: number[]; restMin: number }` for T blocks by minutes, `{ z: 'I' | 'R'; totalMin: number; repMin: number; jogMin: number }`), `src/rules.ts` (`FM_FINAL18`)
- Test: `packages/core/test/plan/fm/final18Tables.test.ts`

**Interfaces:**
- Produces:

```ts
export type F18Session = { cell: Cell; slot: 'long' | 'day4'; raceSlot?: true };
export type F18Week = { p: number; sessions: F18Session[] };
export const FINAL18_KM: Readonly<Record<number, F18Week>>;   // keys 1…17, weeks from the start
export const FINAL18_TIME: Readonly<Record<number, F18Week>>; // keys 1…17; p = 1 (unused)
export const FINAL18_RACE_KM: RaceWeek2Q;                   // 90, 60, Q2, 50, 30, 30, 30 min
export const FINAL18_RACE_TIME: RaceWeek2Q;                 // 90, 60, T 20, 60, 40, 30, 30 min
```

- `FM_FINAL18 = { nativeWeeks: 18, fractions: [.8, .9, .8, .9, 1, .8, 1, .9, .9, .8, .9, .8, 1, .9, .8, .7, .65] }` [DANIELS p359–368; wk 17 0.65 CHOSEN].
- Time notations are expanded at transcription into pieces (the Decisions table), so `fmSession` needs only the new by-minutes pieces.

- [ ] **Step 1: Failing tests**

```ts
it('keeps the printed fractions and session order (km)', () => {
  expect(range(1, 17).map((w) => FINAL18_KM[w]!.p)).toEqual(FM_FINAL18.fractions);
  expect(range(1, 17).map((w) => FINAL18_KM[w]!.sessions.map((s) => s.slot).join())).toEqual([
    'long,day4', 'day4', 'day4,long', 'day4,long', 'long,day4', 'day4', 'long', 'day4,long', 'long',
    'day4,long', 'long', 'long,day4', 'day4', 'long,day4', 'day4', 'long,day4', 'day4']);
});
it('reads ranges as their upper value and wk 3 as a race slot', () => {
  expect(FINAL18_KM[1]!.sessions[0]!.cell.pieces).toEqual([{ z: 'L', km: 30, maxMin: 150 }]);
  expect(FINAL18_KM[3]!.sessions[0]).toMatchObject({ raceSlot: true });
});
it('expands the time notation: TIR 15-10-5 (wk 1)', () => {
  expect(FINAL18_TIME[1]!.sessions[1]!.cell.pieces).toEqual([
    { z: 'E', min: 10 }, { tMin: [5, 5, 5], restMin: 1 }, { rest: 1 },
    { z: 'I', totalMin: 10, repMin: 2, jogMin: 2 }, { z: 'R', totalMin: 5, repMin: 1, jogMin: 2 }, { z: 'E', min: 10 }]);
});
it('reads EM 60-40 as 60 min E then 40 min M (D18), and the km race week day 4 as 50 min (D15)', () => {
  expect(FINAL18_TIME[2]!.sessions[0]!.cell.pieces).toEqual([{ z: 'E', min: 60 }, { z: 'M', min: 40 }]);
  expect(FINAL18_RACE_KM.minutes[4]).toBe(50);
});
```

(The slot list is the session-days rule above applied to the overview's session row; the implementer checks it against `ch14-summary.md` lines 478–498 and fixes this test only if the notes disagree.)

- [ ] **Step 2: Run `npm test -w packages/core -- fm/final18Tables` — Expected: FAIL.**
- [ ] **Step 3: Transcribe Tables 14.7 and 14.8 per the Decisions table; add the pieces and `FM_FINAL18`.**
- [ ] **Step 4: Run — Expected: PASS.**
- [ ] **Step 5: Suggested commit:** `feat(core): Daniels Final 18 marathon cells by km and by time (Tables 14.7, 14.8)`

---

### Task 2: Final 18 km generator

**Files:**
- Create: `packages/core/src/plan/fm/final18.ts`
- Modify: `fm/sessions.ts` (by-minutes pieces), `fm/generate.ts` (route `'final18'`), `plan/types.ts` (`FmPlanId` + `'final18' | 'final18Time'`, `Session.raceSlot?: true`)
- Test: `packages/core/test/plan/fm/final18.test.ts`

**Interfaces:**
- Consumes: `fmCalendar`, `weeksToRace`, `fmSession`, the race-week builder and E fill from `fm/generate.ts` (export them as `buildRaceWeek(…)` and `fillEasy(…)` if 2e-a kept them private).
- Produces: `generateFinal18(input: PlanInput, mode: 'km' | 'time'): Plan`.

- [ ] **Step 1: Failing tests**

```ts
const f18 = { ...base, fmPlan: 'final18' as const, currentKmPerWeek: 130, longestRunKm: 32 };
it('puts L / M on the long-run day and T on day 4, valid', () => {
  const plan = generatePlan(f18);
  expect(validatePlan(plan, f18)).toEqual([]);
  const wk2 = plan.weeks[1]!; // only a T session, on Sunday + 3
  expect(wk2.sessions.filter((s) => s.kind !== 'easy').map((s) => s.date)).toEqual(['2027-01-06']);
});
it('sizes weeks by the printed fraction of P, VDOT now', () => {
  const plan = generatePlan(f18); const P = plan.peakKm;
  expect(plan.weeks.slice(0, 17).map((w) => w.km)).toEqual(FM_FINAL18.fractions.map((p, i) => Math.floor(Math.min(p * P, levelAt(130, 6, i + 1)))));
  expect(new Set(plan.weeks.map((w) => w.vdot))).toEqual(new Set([50]));
});
it('marks the wk 3 T session as a race slot', () => {
  expect(generatePlan(f18).weeks[2]!.sessions.find((s) => s.kind === 'quality')).toMatchObject({ raceSlot: true });
});
// Review Focus 1, 2
it('stays valid at 60 km: long runs and M cut to the caps', () => {
  const i = { ...f18, currentKmPerWeek: 60, longestRunKm: 20 };
  const plan = generatePlan(i);
  expect(validatePlan(plan, i)).toEqual([]);
  expect(plan.maxLongRunKm).toBeLessThanOrEqual(longRunKm({ ...i, goal: 'FM' }, plan.peakKm) + KM_EPS);
});
it('keeps Saturday long runs with T on Tuesday, never a Q the day before an L', () => {
  const i = { ...f18, longRunDay: 5 as const };
  expect(validatePlan(generatePlan(i), i)).toEqual([]);
});
```

- [ ] **Step 2: Run — Expected: FAIL.**
- [ ] **Step 3: Implement `generateFinal18` (km mode); base weeks before when N > 18 (D8), last N weeks when N < 18 (D7).**
- [ ] **Step 4: Run `npm test -w packages/core` — Expected: PASS.**
- [ ] **Step 5: Suggested commit:** `feat(core): Daniels Final 18 marathon plan by km`

---

### Task 3: Final 18 time variant

**Files:**
- Modify: `fm/final18.ts` (mode `'time'`), `fm/sessions.ts` (no caps in time mode; `mOverCap` check), `plan/types.ts` (`Plan.warnings?: 'mOverCap'[]`)
- Test: `fm/final18.test.ts`

- [ ] **Step 1: Failing tests**

```ts
const f18t = { ...f18, fmPlan: 'final18Time' as const };
it('keeps the book minutes: wk 16 ME 80-60 is 80 min M then 60 min E', () => {
  const s = generatePlan(f18t).weeks[15]!.sessions.find((x) => x.kind !== 'easy')!;
  expect(s.steps.map((x) => [x.zone, x.durationS])).toEqual([['M', 4800], ['E', 3600]]);
});
it('splits T 40 into 4 × 10 min with 2 min rest (wk 9)', () => {
  const t = generatePlan(f18t).weeks[8]!.sessions.flatMap((s) => s.steps).find((x) => x.zone === 'T');
  expect(t).toMatchObject({ durationS: 600, repeat: 4, recoveryS: 120 });
});
// Review Focus 3
it('stays valid at VDOT 30 and warns where an M run passes 29 km', () => {
  const i = { ...f18t, vdot: 30 };
  const plan = generatePlan(i);
  expect(validatePlan(plan, i)).toEqual([]);
  expect(plan.warnings ?? []).toEqual([]); // 80 min M at VDOT 30 ≈ 12 km: under the cap
});
```

- [ ] **Step 2: Run — Expected: FAIL.**
- [ ] **Step 3: Implement the time mode; `validatePlan` skips zone-share limits for sessions built from time cells (flag the plan `fmPlan === 'final18Time'` or Basic, D19).**
- [ ] **Step 4: Run — Expected: PASS.**
- [ ] **Step 5: Suggested commit:** `feat(core): Daniels Final 18 marathon plan by time`

---

### Task 4: 5-week cycle

**Files:**
- Create: `packages/core/src/plan/fm/cycle5.ts`
- Modify: `fm/generate.ts` (route `'cycle5'`), `plan/types.ts` (`FmPlanId` + `'cycle5'`), `src/rules.ts` (`FM_CYCLE5`)
- Test: `packages/core/test/plan/fm/cycle5.test.ts`

**Interfaces:**
- Consumes: `qualitySession`, `longRun` E-only helper (or `fmSession({ pieces: [{ z: 'L', km }] })`), `zoneLimitKm`, `TABLE_2Q` weeks 3–2 and race week, `bandOf`.
- Produces: `generateCycle5(input: PlanInput): Plan`; `FM_CYCLE5 = { longDay: ['L', 'M', 'L', 'M', 'L'], fast: ['R', 'R', 'I', 'R', 'IR'], tOffset: 3, fastOffset: 4, strideOffsets: [1, 6], tailWeeks: 3 }` [DANIELS p355–356].

- [ ] **Step 1: Failing tests**

```ts
const c5 = { ...base, fmPlan: 'cycle5' as const };
it('runs L/M on the long-run day, T at +3, R/I at +4 by cycle week, valid', () => {
  const plan = generatePlan(c5); // 18 weeks: book weeks 18…4 = 3 cycles
  expect(validatePlan(plan, c5)).toEqual([]);
  const kinds = plan.weeks.slice(0, 15).map((w) => w.sessions.filter((s) => s.kind !== 'easy').map(zonesOf).join('|'));
  expect(kinds.slice(0, 5)).toEqual(['E|T|R', 'M|T|R', 'E|T|I', 'M|T|R', 'E|T|I+R']); // zonesOf: fast zones of a session, E for a plain long run
});
it('ends with 2Q weeks 3–1 for the band, no strides', () => {
  const plan = generatePlan(c5);
  expect(plan.weeks.slice(-3).every((w) => w.sessions.every((s) => s.kind !== 'easy' || s.steps.length === 1))).toBe(true);
});
// Review Focus 4, 5
it('lines up 13 weeks so book week 4 is cycle week 5', () => {
  const plan = generatePlan({ ...c5, today: '2027-01-31' }); // 13 weeks
  expect(plan.weeks.slice(0, 10).map((w) => w.sessions.find((s) => s.date === addDays(w.start, 4))).map(zonesOf))
    .toEqual(['R', 'R', 'I', 'R', 'I+R', 'R', 'R', 'I', 'R', 'I+R']);
});
it('stays valid with 3 runs (no E day left)', () => {
  const i = { ...c5, runsPerWeek: 3 as const, currentKmPerWeek: 40, longestRunKm: 15 };
  expect(validatePlan(generatePlan(i), i)).toEqual([]);
});
```

- [ ] **Step 2: Run — Expected: FAIL.**
- [ ] **Step 3: Implement `generateCycle5`; when N − 3 is not a multiple of 5, the first cycle is cut from its start (last N weeks, D7); N > 18 just adds cycles (the book: "can be repeated many times", no base weeks).**
- [ ] **Step 4: Run `npm test`, `npm run typecheck`, `npm run lint` — Expected: green.**
- [ ] **Step 5: Docs: spec 7.3 status line; `daniels-rules.md` bullet. Suggested commit:** `feat(core): Daniels 5-week cycle marathon plan (Table 14.5)`

## Done when

`fmPlan: 'final18' | 'final18Time' | 'cycle5'` give valid plans across runs 4–6 × km 40–160 × weeks 12, 18, 26; a sample of each is shown to the owner next to the book table before the PR.
