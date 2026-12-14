# PacePlan Plan 2a: Plan Generator + Goal Checks (core) Implementation Plan

**Status (2026-12-14):** done (Tasks 1–10, merged). Decision D2 and the phase/volume/test rules here are replaced by the book design (`../specs/2026-12-14-daniels-book-alignment-design.md`), built in Plans 2c–2e. Read this file as history.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `packages/core` turns a create-plan input (spec 5.4) into a week-by-week training plan (spec 7.3) and labels the goal and the minimums (spec 7.4). No UI, no Supabase.

**Architecture:** The new code lives in `packages/core/src/plan/`, one file per rule group (calendar, phases, volume, limits, templates, schedule, validate, generate, goal). Every threshold goes in `rules.ts` with its source label. `generatePlan` composes the pure steps. `validatePlan` checks every hard rule on any plan, so tests run it on a grid of inputs, and M2's agent proposals (spec 9b) reuse it. Dates are `YYYY-MM-DD` strings with UTC math, which keeps them free of time zones and DST.

**Tech Stack:** TypeScript (strict), Vitest. No new dependencies.

**Spec:** `docs/spec.md` 5.4, 7.2, 7.3, 7.4 and `docs/research/daniels-rules.md` R§1–6, R§8–10. Read both. Roadmap: `docs/superpowers/plans/2026-12-11-pace-plan-roadmap-and-foundation.md`.

## Global Constraints

- `packages/core` never imports React, React Native, Expo or Supabase.
- Every rule constant lives in `rules.ts` with a `[DANIELS Ch.x]`, `[OTHER ...]` or `[CHOSEN]` label. Numbers marked ⚠ in spec 7.3 keep `⚠ check in book` in their label. No other file holds a threshold.
- All paces come from the current VDOT (`pacesForVdot`), never from the goal time (spec 7.4).
- A session is an ordered list of steps (spec 7.3, "Session model"). Changing VDOT recomputes paces and never rewrites the structure. So every km total is VDOT-independent: recoveries are distances, strides count as 0 km. Only the minute caps (long run 150 min, M 110 min, split T 30 min) read paces, and they use the VDOT at creation.
- Sessions come from our own templates (D2 below). No plan is copied from the book.
- Weeks run Mon–Sun. Race day is the last day of week N. Km only.
- Tests first. Before a task is done, `npm test`, `npm run typecheck` and `npm run lint` all pass. Never disable a test or lint rule.
- Do not commit without the user's review.
- **Ship gate:** the plan generator is not shown to users (Plan 3) until the ⚠ numbers in spec 15 are checked in the book. This plan can merge before that check.

## Decision D2: what this plan chooses (needs the user's approval before Task 6)

The spec leaves these points open. Each becomes a `[CHOSEN]` constant (or, for the step model, a type). **Owner 2026-12-11:** login is magic link + Google + Apple (for Plan 2b; App Store 4.8), and the create-plan form gets a "longest run in the last 30 days (km)" field (Task 1 updates spec 5.4).

| # | Point | Proposal |
| --- | --- | --- |
| a | Odd N taper length (the table only gives even N) | HM: 2 weeks if N ≥ 20, else 1. FM: 3 if N ≥ 20, 2 if N ≥ 10, else 1. This fits every row of the table. |
| b | Week km rounding | Round down to the whole km, at every staircase step (review fix: rounding only the shown week broke the 10% rule). |
| c | Partial first week (≥ 4 days, counted as week 1), and a race week ending before Sunday | km = level × days / 7. Sessions that fall before today are dropped. |
| d | Week 0 runs | `max(1, round(runsPerWeek × days / 7))` E runs on the last days of week 0. Strides on the 3rd and later E run (spec: "after 2 E days"). |
| e | Recovery week | Every 4th week of the count (4, 8, 12, …), except taper and test weeks. |
| f | Test week km | 80% of the previous week (spec range 80–85%; lower end). |
| g | Test day | On the long-run day; that week's long run is dropped. The light Q is 3 days before. |
| h | Long run length | The smallest of its caps, rounded down to 0.5 km. |
| i | Warm-up / cool-down of every Q and the test | 2 km E before, 2 km E after. They count as E km. |
| j | Strides | 6 × 20 s at R pace after an E run; 0 km. |
| k | R session | Reps of 400 m R with 400 m jog. Count = floor(R km / 0.4). |
| l | I session | Reps of 1000 m I with 400 m jog. Count = floor(I km / 1). |
| m | T session | T km < 4: one continuous run (rounded down to 0.5 km). Otherwise reps of 2 km with 400 m jog; total T ≤ 30 min ⚠ at creation pace. |
| n | M in the FM long run | Phase III: 25% of the long run. Phase IV (before taper): 40%. Capped by the M limit, rounded down to the whole km. Above 8 km, split into 2 equal segments with 1 km E between. Placed after the first 30% of the long run, the rest is E. |
| o | HM long run in Phase IV | Ends with 2 T reps of 10 min each at creation T pace, stored as distance (rounded to 100 m), with 400 m jog, if the week's T limit allows them; otherwise all E. (Ruling in Task 6: a 2 min jog as duration would count 0 km.) |
| p | Taper "short" Q | That phase's session at 50% of its fast km, floors still apply. With 5–6 runs: 2 short Q in a 2–3 week taper except in race week, which has 1. |
| q | Phase → Q type | II: R (Q2 also R). III: I (Q2 T). IV: T (Q2 = FM long run with M, HM: I at 50% of the I limit). Taper: T. Test week light Q: T at 50%. |
| r | Weekly day pattern (offset from the long-run day L, wrapping within the week) | Long run L. Q1 = L+2, Q2 = L+4 (= L−3). With one Q: L+3. Rest days are taken from L+1, then L+5, L+3, L+6, L+2, L+4, skipping Q days, until runs/week is met. |
| s | Race week | The long run is dropped. The race is the session on race day. Short Q at race−4 days. A race before Sunday: the 7 days before it follow these rules too; last week's long run and Qs there become E runs of race-week size (owner 2026-12-11). Every E run in the 7 days before the race is at most race-week size (owner 2026-12-12). |
| t | E km in a week | What remains after long run, Q and test km is split evenly over the E runs, rounded down to 0.5 km. If an E run would fall below 3 km, drop E runs (they become rest days) until each has ≥ 3 km or none is left. An E run is never longer than the week's long run (else the last long run; week 0: the input's longest run); the excess is not run and Week.km stays the planned km (owner 2026-12-11). |
| u | Step model | `{ zone, distanceM? , durationS?, repeat?, recoveryM? }`. `recoveryM` is an E jog between reps (repeat − 1 times). This adds one field to spec 7.3's model. |
| v | Input bounds | current km/week 0–200, longest run 5–50 km (review fix: below 5 km the 110% cap never grows) and ≤ current km/week, goal time within `RESULT_LIMITS` duration bounds. |
| w | HM test distance ("5K or 10K") | 10K. |
| x | Test week when N − 5 < 4 (N = 8) | The lower bound wins: week 4. |
| y | Recovery week km ("km stays the same") | It keeps its staircase km; only the Q sessions are removed (Daniels' way, research item 2). |

## Review Focus

1. **Start day.** Today is Monday, Thursday (4 days before the first Monday) or Friday (3 days). Expect respectively: no leftover days, a partial week 1, or week 0 → Task 2 test `planCalendar start days`.
2. **Current km above the runs/week cap** (70 km with 3 runs, cap 45): no week goes above 45, and no week is negative → Task 4 test `weekly km respects runs/week cap from a high start`.
3. **Very low volume** (HM, 10 km/week, 3 runs): Q fast km below the floor becomes E + strides, and no session has 0 or negative km → Task 9 grid test.
4. **10% rule after a dip** (recovery, test or taper week, then the next week): compared with the highest of the previous 3 weeks, not just the week before → Task 8 test `10% rule uses max of previous 3 weeks`.
5. **HM test in an FM plan** (21.1 km → 8 E days): the Q that would come early in the next week becomes E across the week boundary → Task 7 test `post-test recovery crosses the week boundary`.

---

## File structure

```
packages/core/src/
  rules.ts                 # + PLAN_* constants (Task 1)
  plan/
    types.ts               # PlanInput, Plan, Week, Session, Step, Phase, Weekday
    dates.ts               # IsoDate math (UTC)
    calendar.ts            # planCalendar: week 0, partial week, N
    input.ts               # validatePlanInput
    phases.ts              # phaseLengths, taperWeeks
    volume.ts              # weeklyKm, peakKm
    limits.ts              # qualityFastKm, longRunKm
    templates.ts           # session builders (D2 k–q)
    schedule.ts            # week day layout, test week, post-test recovery
    validate.ts            # validatePlan → Violation[]
    generate.ts            # generatePlan
    goal.ts                # goalLabel, checkMinimums
    index.ts               # re-exports
  index.ts                 # + export * from './plan'
packages/core/test/plan/   # one *.test.ts per file above
```

### Task 1: Types, dates, rule constants, spec update

**Files:**
- Create: `packages/core/src/plan/types.ts`, `packages/core/src/plan/dates.ts`, `packages/core/src/plan/index.ts`
- Modify: `packages/core/src/rules.ts`, `packages/core/src/index.ts`, `docs/spec.md` (5.2, 5.4, 7.3 step model)
- Test: `packages/core/test/plan/dates.test.ts`, `packages/core/test/rules.test.ts`

**Interfaces:**
- Produces:
  - `type IsoDate = string` (`YYYY-MM-DD`)
  - `type Weekday = 0|1|2|3|4|5|6` (0 = Monday)
  - `type Goal = 'HM' | 'FM'`
  - `type Phase = 'pre' | 'I' | 'II' | 'III' | 'IV'`. `pre` is week 0.
  - `type StepZone = 'E' | 'M' | 'T' | 'I' | 'R' | 'race'`
  - `type Step = { zone: StepZone; distanceM?: number; durationS?: number; repeat?: number; recoveryM?: number }`
  - `type SessionKind = 'easy' | 'long' | 'quality' | 'test' | 'race'`
  - `type Session = { date: IsoDate; kind: SessionKind; steps: Step[] }`
  - `type Week = { index: number; phase: Phase; start: IsoDate; days: number; km: number; recovery: boolean; taper: boolean; test: boolean; sessions: Session[] }`
  - `type PlanInput = { goal: Goal; today: IsoDate; raceDate: IsoDate; goalTimeS: number; runsPerWeek: 3|4|5|6; longRunDay: Weekday; currentKmPerWeek: number; longestRunKm: number; canRun5k: boolean; vdot: number }`
  - `type Plan = { goal: Goal; raceDate: IsoDate; weeks: Week[]; peakKm: number; maxLongRunKm: number }`
  - `addDays(d: IsoDate, n: number): IsoDate`, `daysBetween(a: IsoDate, b: IsoDate): number` (b − a), `weekday(d: IsoDate): Weekday`, `mondayOf(d: IsoDate): IsoDate`
  - `stepKm(step: Step): number`: distance × repeat, plus recovery × (repeat − 1), in km. Duration steps count 0.
  - `sessionKm(s: Session): number`

- [ ] **Step 1: Write the failing tests**

```ts
// dates.test.ts
expect(addDays('2027-03-27', 2)).toBe('2027-03-29'); // crosses EU DST, no hour shift
expect(daysBetween('2026-12-31', '2027-01-04')).toBe(4);
expect(weekday('2026-12-14')).toBe(0); // Monday
expect(weekday('2026-12-20')).toBe(6);
expect(mondayOf('2026-12-17')).toBe('2026-12-14');
expect(stepKm({ zone: 'I', distanceM: 1000, repeat: 5, recoveryM: 400 })).toBeCloseTo(6.6);
expect(stepKm({ zone: 'R', durationS: 20, repeat: 6 })).toBe(0);
// rules.test.ts: every PLAN_* export has a source label (extend the existing label check to the new constants)
```

- [ ] **Step 2: Run** `npm test -w @paceplan/core`. Expected: FAIL, the module is missing.
- [ ] **Step 3: Implement** the types and the date helpers (`Date.UTC` and `getUTCDay` only).
- [ ] **Step 4: Add the rule constants to `rules.ts`.** Every value is copied from spec 7.3/7.4 with its label, plus the D2 values as `[CHOSEN, D2x]`:
  - `PLAN_WEEKS` (min 8 / max 20 weeks out, week-0 threshold 4 days)
  - `PHASE_PRIORITY` (the 4 sets of priority numbers)
  - `TAPER` (D2a and the % table)
  - `VOLUME` (step 1.6 km × runs, 16 km, 10%, every 3 weeks; 110% over the previous 3 weeks; peak cap by runs; recovery every 4th week; test week 0.8; low base 50% and min Phase I weeks HM 4 / FM 6)
  - `LONG_RUN` (64 km split, 30% / 25%, 150 min, 110% of the longest run in the last 30 days)
  - `QUALITY_LIMITS` (M/T/I/R limits with ⚠ labels, floors, 80% easy ⚠)
  - `Q_PER_WEEK` (the runs × phase table)
  - `MID_TEST` (0.5 × N clamped to [4, N − 5], ≥ 6 weeks for FM, FM HM-test needs N ≥ 14, 1 E day per 3 km)
  - `SESSION_TEMPLATES` (D2 i–q)
  - `GOAL_GAP` (N/6, N/4, ×1.5 below VDOT 40, FM peak < 60 note)
  - `MINIMUMS` (the 7.4 table)
  - `PLAN_INPUT_LIMITS` (D2v)
- [ ] **Step 5: Update `docs/spec.md`.**
  - 5.2: login is magic link, Google or Apple (owner 2026-12-11; App Store 4.8).
  - 5.4: add "longest run in the last 30 days (km)".
  - 7.3 "Session model": add `recoveryM` (D2u).
- [ ] **Step 6: Run** `npm test`, `npm run typecheck`, `npm run lint`. Expected: all pass.
- [ ] **Step 7: Commit** `feat(core): plan types, date helpers and plan rule constants`

### Task 2: Calendar and input validation

**Files:** Create `plan/calendar.ts`, `plan/input.ts`. Test `test/plan/calendar.test.ts`, `test/plan/input.test.ts`.

**Interfaces:**
- Produces:
  - `planCalendar(today: IsoDate, raceDate: IsoDate): { week0: { start: IsoDate; days: number } | null; weeks: { index: number; start: IsoDate; days: number }[] }`
    - `weeks` are numbered 1..N. A partial first week (≥ 4 leftover days) is week 1, with `start = today` and `days` < 7.
    - The last week ends on race day: `days` = weekday(race) + 1.
  - `type PlanInputError = 'raceTooSoon' | 'raceTooFar' | 'cannotRun5k' | 'kmOutOfRange' | 'longestRunOutOfRange' | 'goalTimeOutOfRange'`
  - `validatePlanInput(input: PlanInput): PlanInputError[]`. Race 56–140 days out.

- [ ] **Step 1: Write the failing tests.** `planCalendar start days`, with the race on Sunday 2027-03-07:
  - today Mon 2026-12-14 → `week0 = null`, N = 12, week 1 starts 2026-12-14 with 7 days;
  - today Thu 2026-12-10 → `week0 = null`, week 1 = { start 2026-12-10, days 4 }, N = 13;
  - today Fri 2026-12-11 → `week0 = { start 2026-12-11, days 3 }`, N = 12.
  - Race on Wednesday: the last week has 3 days.
  - Input: race 55 days out → `raceTooSoon`; 141 → `raceTooFar`; `canRun5k: false` → `cannotRun5k`; longest run 30 with 20 km/week → `longestRunOutOfRange`.
- [ ] **Step 2: Run, expect FAIL. Step 3: Implement. Step 4: Run, expect PASS** (all three commands).
- [ ] **Step 5: Commit** `feat(core): plan calendar and input validation`

### Task 3: Phases and taper

**Files:** Create `plan/phases.ts`. Test `test/plan/phases.test.ts`.

**Interfaces:**
- Produces:
  - `phaseLengths(n: number, goal: Goal, lowBase: boolean): { I: number; II: number; III: number; IV: number; taper: number }`. Taper is part of IV, cut from its end.
  - `phaseOfWeek(lengths, index: number): Phase`

- [ ] **Step 1: Write the failing test** `matches spec 7.3 phase table`. `it.each` over the 7 rows (N = 8…20), HM and FM, `lowBase: false`. Expect exactly the table's I/II/III/IV/taper values.
  - Odd N: 9, 13, 19 sum to N, and taper follows D2a.
  - Low base: FM, N = 16 (4/3/6/3) → 2 weeks move from II to I, the single II week left merges into III, so expect I = 6, II = 0, III = 7, IV = 3. HM, N = 12 → I = 4, II = 2.
  - Never III < 2.
- [ ] **Step 2: Run FAIL. Step 3: Implement.** Count the priority numbers 1..N per phase, merge a single II week into III, then apply the low-base shift. **Step 4: Run PASS.**
- [ ] **Step 5: Commit** `feat(core): training phases and taper length`

### Task 4: Weekly volume

**Files:** Create `plan/volume.ts`. Test `test/plan/volume.test.ts`.

**Interfaces:**
- Consumes: `phaseLengths`, `planCalendar`.
- Produces:
  - `peakKm(currentKm: number, runsPerWeek: 3|4|5|6, weeksBeforeIV: number): number`
  - `weeklyKm(args: { currentKm: number; runsPerWeek: 3|4|5|6; goal: Goal; lengths; weekDays: number[]; testWeek: number | null }): number[]`. Index 0 = week 1. Week 0 km is computed by the caller (`currentKm × days / 7`).

- [ ] **Step 1: Write the failing tests.**
  - Staircase: 30 km, 5 runs → 30, 30, 30, 33, 33, 33, 36. The first step is min(8, 16, 3) = 3, the next min(8, 16, 3.3) = 3.3. Levels keep their decimals; only the shown week km is floored (D2b).
  - Peak cap: 40 km, 3 runs, 12 weeks → no week > 45.
  - `weekly km respects runs/week cap from a high start`: 70 km, 3 runs → every week ≤ 45, every week > 0.
  - Recovery weeks (4, 8, …) keep their staircase km (D2y). Their missing Q is checked in Task 9.
  - Taper FM, peak 60: −3 = 51, −2 = 45, −1 = 30. HM, peak 60: −1 = 36.
  - Test week = floor(0.8 × the previous week).
  - Partial week 1 with 4 days, 35 km → 20.
- [ ] **Step 2: Run FAIL. Step 3: Implement. Step 4: Run PASS.**
- [ ] **Step 5: Commit** `feat(core): weekly volume staircase, peak and taper`

### Task 5: Long run and quality limits

**Files:** Create `plan/limits.ts`. Test `test/plan/limits.test.ts`.

**Interfaces:**
- Produces:
  - `longRunKm(args: { weekKm: number; eSlowSecPerKm: number; longestRecentKm: number }): number`. The smallest of: 30% (week < 64) or min(25%, 150 min at E slow), and 110% of `longestRecentKm`. Rounded down to 0.5 (D2h).
  - `qualityFastKm(zone: 'M'|'T'|'I'|'R', weekKm: number, paceSecPerKm: number): number | null`. Returns `null` below the floor.

- [ ] **Step 1: Write the failing tests.**
  - Long run: 50 km week → 15. 80 km week, E slow 6:00/km → min(20, 25) = 20. 100 km week, E slow 7:00/km → 150 min = 21.4 → 21. Longest recent run 10 → 11.
  - Limits: T at 40 km → 4. I at 150 km → 10 (the 10 km cap). R at 20 km → 1 → `null` (floor 1.6). M at 120 km, M pace 5:00 → min(24, 29, 22) = 22.
- [ ] **Step 2: Run FAIL. Step 3: Implement. Step 4: Run PASS.**
- [ ] **Step 5: Commit** `feat(core): long-run and quality-session limits`

### Task 6: Session templates (needs D2 approved)

**Files:** Create `plan/templates.ts`. Test `test/plan/templates.test.ts`.

**Interfaces:**
- Produces:
  - `easyRun(km: number, strides: boolean): Step[]`
  - `qualitySession(zone: 'T'|'I'|'R', fastKm: number, tPaceSecPerKm: number): Step[]` (D2 i, k, l, m)
  - `longRun(km: number, extra: { mKm?: number; hmT?: boolean }): Step[]` (D2 n, o)
  - `testSession(distanceM: number): Step[]` (D2i, plus a `race` step)

- [ ] **Step 1: Write the failing tests.**
  - `qualitySession('I', 5, …)` → `[{E 2000}, {I 1000 ×5 rec 400}, {E 2000}]`, `sessionKm` = 10.6.
  - `qualitySession('T', 3.2, …)` → one continuous step of 3000 m.
  - `qualitySession('T', 8, 255)` → 4 × 2 km (34 min > 30 ⚠), so it shrinks to 3 × 2 km.
  - `longRun(20, { mKm: 5 })` → E 6 km, M 5 km, E 9 km. `mKm: 10` → 2 × 5 km M with 1 km E between.
  - `easyRun(6, true)` ends with `{ R, durationS 20, repeat 6 }`.
- [ ] **Step 2: Run FAIL. Step 3: Implement. Step 4: Run PASS.**
- [ ] **Step 5: Commit** `feat(core): session templates`

### Task 7: Week schedule, mid-plan test, post-test recovery

**Files:** Create `plan/schedule.ts`. Test `test/plan/schedule.test.ts`.

**Interfaces:**
- Produces:
  - `weekPattern(longRunDay: Weekday, runsPerWeek: number, qCount: 0|1|2): { long: Weekday; q: Weekday[]; easy: Weekday[] }` (D2r)
  - `midPlanTest(goal: Goal, n: number): { week: number; distanceM: number }`. HM → 10K (D2w). FM: HM if N ≥ 14, else 10K. Week = `round(N × 0.5)` clamped to [4, N − 5] (D2x), and for FM ≤ N − 6.
  - `applyPostTestRecovery(weeks: Week[], testDate: IsoDate, distanceM: number): Week[]`. Every `quality` session within `ceil(km / 3)` days after the test becomes an `easy` run of the same total km.

- [ ] **Step 1: Write the failing tests.**
  - Sunday long run (6), 5 runs, 2 Q → long 6, q [1, 3] (Tue, Thu), rest [0, 4] (Mon, Fri), easy [2, 5].
  - Sunday, 3 runs, 1 Q → q [2] (Wed), easy [3] (Thu), rest Mon, Tue, Fri, Sat.
  - `midPlanTest('HM', 12)` → week 6, 10 km. `('HM', 8)` → week 4 (D2x). `('FM', 16)` → week 8, HM. `('FM', 10)` → week 4, 10K.
  - `post-test recovery crosses the week boundary`: HM test on Sunday → the next week's Tuesday and Thursday Q become easy.
- [ ] **Step 2: Run FAIL. Step 3: Implement. Step 4: Run PASS.**
- [ ] **Step 5: Commit** `feat(core): weekly schedule and mid-plan test`

### Task 8: Plan validator

**Files:** Create `plan/validate.ts`. Test `test/plan/validate.test.ts`.

**Interfaces:**
- Produces:
  - `type Violation = { week: number; date?: IsoDate; rule: 'oneSessionPerDay' | 'tenPercent' | 'qualityLimit' | 'qualityPerWeek' | 'easyShare' | 'longRunCap' | 'qSpacing' | 'noRIBeforeLong' | 'postTestRecovery' }`
  - `validatePlan(plan: Plan, input: PlanInput): Violation[]`

- [ ] **Step 1: Write the failing tests.** Build each bad plan by hand from a small helper and expect exactly one violation:
  - two sessions on one date;
  - `10% rule uses max of previous 3 weeks`: weeks 40, 40, 30, 44 is allowed; 40, 40, 30, 45 gives `tenPercent` on week 4;
  - I fast km 9 in a 100 km week;
  - 3 Q in one week;
  - Q the day after the long run;
  - I on the day before the long run;
  - E + M share 75%.
  - A clean hand-made plan gives `[]`.
- [ ] **Step 2: Run FAIL. Step 3: Implement. Step 4: Run PASS.**
- [ ] **Step 5: Commit** `feat(core): plan validator`

### Task 9: generatePlan

**Files:** Create `plan/generate.ts`. Test `test/plan/generate.test.ts`.

**Interfaces:**
- Consumes: Tasks 2–8, `pacesForVdot`.
- Produces: `generatePlan(input: PlanInput): Plan`. Call it only after `validatePlanInput` returns `[]`; it throws otherwise.

- [ ] **Step 1: Write the failing tests.**
  - Grid: goal × runs/week 3–6 × N 8, 12, 16, 20 × current km 10, 30, 60, 90 × long-run day Sat/Sun × start Mon/Thu/Fri. For each, `validatePlan` gives `[]`, every session km > 0, the last session is the race on race day, and the weeks are consecutive.
  - Spot check (HM, 12 weeks from Mon 2026-12-14, 4 runs, Sunday long run, 30 km, longest 10 km, VDOT 45): week 1 has no Q and 4 runs; the test week is 6; race week km = floor(0.6 × peak).
  - Below-floor case (HM, 10 km/week, 3 runs): no `quality` session, E + strides instead.
- [ ] **Step 2: Run FAIL. Step 3: Implement** the composition: calendar → phases (low base needs the peak first; the peak does not depend on the I/II split) → volume → for each week, the Q types (D2q), the pattern, the templates, the E km (D2t) → test week and post-test recovery → race week. Week 0 follows D2d. In Phase I, 3 E runs a week get strides when I > 3 weeks. Recovery weeks have no Q. The partial week 1's long run is capped at `longestRunKm`. **Step 4: Run PASS.** If a grid case fails `validatePlan`, fix the generator; never loosen the validator.
- [ ] **Step 5: Commit** `feat(core): generatePlan`

### Task 10: Goal label and minimums

**Files:** Create `plan/goal.ts`. Test `test/plan/goal.test.ts`.

**Interfaces:**
- Consumes: `vdotFromResult`, `raceTimeForVdot`, `Plan`.
- Produces:
  - `type GoalLabel = 'conservative' | 'achievable' | 'ambitious' | 'unrealistic'`
  - `goalCheck(input: PlanInput, n: number): { label: GoalLabel; suggestedTimeS?: number }`. `suggestedTimeS` is set only for `unrealistic`: the time at VDOT_now + N/6.
  - `type MinimumCheck = { block: ('hmKmTooLow' | 'fmKmTooLow' | 'fmShortPlanLowKm')[]; warn: ('lowKm' | 'lowPeak' | 'shortLongRun' | 'threeRuns')[]; finishGoal: boolean; fmOverPredicts: boolean }`
  - `checkMinimums(input: PlanInput, plan: Plan | null): MinimumCheck`. With `plan = null`, only the input-only rules run, so the form can block before generating.

- [ ] **Step 1: Write the failing tests.**
  - N = 12, VDOT 45: gap 0 → conservative; gap 2 → achievable (≤ 2); gap 2.5 → ambitious (≤ 3); gap 3.5 → unrealistic, with `suggestedTimeS = raceTimeForVdot(21097.5, 47)`.
  - VDOT 38 is not possible (blocked < 39), so test the × 1.5 rule at VDOT 39.5.
  - HM 9 km/week → block. FM 35 km/week, N = 10 → `fmShortPlanLowKm`. FM 3 runs → warn `threeRuns` and `finishGoal`. FM peak 55 → `fmOverPredicts`.
- [ ] **Step 2: Run FAIL. Step 3: Implement. Step 4: Run PASS.**
- [ ] **Step 5: Commit** `feat(core): goal label and plan minimums`

---

## After Plan 2a

- **Plan 2b** (data + login): schema and RLS for profile, results/VDOT history, plan (JSON weeks), sessions, logs and disclaimer acceptance. Login by magic link, Google and Apple; deep link `paceplan://`. Gates: Supabase project, Apple Developer account, schema and RLS approved by the user. It is written when those exist.
- The roadmap row "2" is split into 2a and 2b (Task 1 updates the roadmap table).
