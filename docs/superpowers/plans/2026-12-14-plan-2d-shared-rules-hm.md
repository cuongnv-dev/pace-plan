# Plan 2d: Shared rules and the HM generator (ch.13) Implementation Plan

**Status (2026-12-14):** written, waiting for the owner's review (the HM week table in Task 4 needs approval before Task 4 is coded). Starts from `develop` after PR #29 (Plan 2c) is merged; until then, branch from `feat/plan-2c-book-paces`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The plan generator follows the book's shared rules (ch.4, p354) for both distances, and HM plans follow chapter 13 (Phases I–IV, native 24 weeks, fitted to 12–26 weeks).

**Architecture:** Shared helpers (`limits.ts`, `templates.ts`, `volume.ts`, `validate.ts`) take the book rules. HM gets its own generator in `packages/core/src/plan/hm/` (week pattern table, session builders, generator); `generatePlan` dispatches on `goal`. FM keeps today's generator, adjusted only where a shared rule changes, until Plan 2e replaces it.

**Tech Stack:** TypeScript, Vitest (`packages/core`); one small change in `apps/mobile/src/data` (Jest).

**Spec:** `docs/spec.md` 7.2–7.4 (v0.3) and `docs/superpowers/specs/2026-12-14-daniels-book-alignment-design.md` sections 5.2, 5.3, 5.5 (HM), 5.8. Book notes (local only): `docs/research/book-notes/ch13-summary.md`.

## Global Constraints

- `packages/core`: pure TS, no UI or Supabase import; tests first (CLAUDE.md).
- Every threshold lives in `packages/core/src/rules.ts` with its source label (`[DANIELS p.X]`, `[CHOSEN]`, `[OTHER]`); `rules.test.ts` enforces labels.
- No book table or workout text in code. The HM week table below is a pattern of session *codes* per week (approved structure, design section 1); sizes come from limits.
- The book wins where it has a rule; [CHOSEN] only fills gaps (owner 2026-12-14). When unsure about a training rule, stop and ask the owner; do not invent one.
- No schema or RLS change (none is needed: weeks and steps are jsonb).
- Never commit: each task ends with a proposed commit message and file list for the owner. No Co-Authored-By trailer.
- Before saying a task is done: `npm test`, `npm run typecheck`, `npm run lint` from the repo root, all passing.

## Decisions for the owner (approve with the plan)

1. **HM week table** (Task 4) — derived from ch.13 tables 13.1–13.3 as session codes.
2. **HM weeks end on race day.** HM plan weeks are 7-day blocks ending on race day (a Saturday race gives Sunday–Saturday weeks, like the book). Weeks 1–21 place sessions from the user's long-run day; the last 3 weeks use the book's days counted back from the race (book shape: last long run 20 days out, last M run 14 days out, 90 min E 7 days out). *My call; the alternative (Monday weeks, as FM) breaks the book's taper when the race is not on Sunday.*
3. **Volume in the last two weeks.** The book gives no km for HM weeks 23–24. Week 23 = 85% of P (today's [CHOSEN] taper value), race week = the book's minutes (sessions by time, km estimated at the slow E pace).
4. **L-day combos below their minimum** (weeks 19 and 21 long sessions with M) fall back to a plain long run, not E + strides: the long run is already easy running. Other sessions below a floor or book minimum become E + strides (owner 2026-12-14).
5. **HM broken T "≥ 6 km"** (p303, flagged as doubtful in the notes) is not used; the T floor stays 3 km [CHOSEN]. Using it would remove T for everyone under 60 km/week.
6. **HM 129 km cap** needs no code: the runs/week caps (max 110 km) are always lower. Recorded as a label only.

## Review Focus

1. A race on a weekday other than Sunday, with the long-run day on the race weekday (e.g. both Saturday): no two hard sessions on one day, no long run in the 6 days before the race. Test in Task 5.
2. 3 and 4 runs a week in Phase III, where the book puts Q on consecutive days: 4 runs moves T so one non-Q day sits between the two Q. Test in Task 5.
3. N = 12 and N = 26 (both ends), with a partial first week and with week 0: phase lengths and native-week mapping stay valid. Test in Tasks 4 and 5.
4. Low volume (10–20 km/week): every Q below its floor or book minimum becomes E + strides, no E run under 30 min, no session over its cap. Test in Task 5.
5. VDOT 30 (slow paces): rep lengths switch to I 400 m and R 200 m; the 30-min E minimum and 120-min long-run cap are computed at the slow E pace. Test in Tasks 2 and 5.

---

### Task 1: Remove the v0.2 rules the book does not use; plan length 12–26 weeks; staircase every 4 weeks

**Files:**
- Modify: `packages/core/src/rules.ts`, `packages/core/src/plan/{types,volume,validate,schedule,generate,templates,input,goal}.ts`
- Modify: `apps/mobile/src/data/planRows.logic.ts` (drop `test` from the week row)
- Test: `packages/core/test/plan/{volume,validate,schedule,generate,input,goal,rules}.test.ts`, `apps/mobile/src/data/__tests__/planRows.logic.test.ts`, `packages/core/test/rules.test.ts`

**Interfaces:**
- Produces: `Week` without `test`; `PLAN_WEEKS.minDaysOut = 84`, `maxDaysOut = 182`; `VOLUME.stepEveryWeeks = 4`; `applyPostRaceRecovery(weeks, raceDate, distanceM)` (renamed from `applyPostTestRecovery`, kept for later user-added races, spec 7.3) using `RACE_RECOVERY.kmPerEasyDay = 3`.
- Removed: `MID_TEST`, `midPlanTest`, `testSession`, `VOLUME.maxRise/riseLookbackWeeks/testWeekFraction`, `QUALITY_LIMITS.minEasyShare`, `breaksEasyShare`, violation rules `tenPercent`, `easyShare`, `postTestRecovery`, `MINIMUMS.FM.shortPlanWeeks/shortPlanBlockKm` and block `fmShortPlanLowKm` (unreachable once N ≥ 12).

- [ ] **Step 1: Write the failing tests**
  - `input.test.ts`: race 83 days out → `['raceTooSoon']`; 84 → `[]`; 182 → `[]`; 183 → `['raceTooFar']`.
  - `volume.test.ts`: with 50 km, 5 runs, weeks 1–4 hold 50, week 5 = 50 + min(8, 16, 5) = 55, week 9 = 55 + 5 = 60 (floor at each step).
  - `rules.test.ts`: `VOLUME.stepEveryWeeks === 4`, `PLAN_WEEKS` 84/182; no export named `MID_TEST`.
  - `validate.test.ts`: a plan where week 2 is 140% of week 1 gives no violation (10% rule gone); a week at 30% T/I/R gives no `easyShare`.
  - `generate.test.ts`: grid `n` becomes `[12, 16, 20, 26]`; no session has `kind === 'test'`; no week has a `test` key.
  - `goal.test.ts`: FM at 12 weeks and 30 km gives no `fmShortPlanLowKm`.
  - `planRows.logic.test.ts`: week rows have no `test` key.

- [ ] **Step 2: Run and watch them fail** — `npm test`. Expected: the new assertions fail (old limits, old staircase, `test` key present).

- [ ] **Step 3: Implement.** Delete the listed items; `weeklyKm` loses `testWeek`; the FM generator loses its test week and the 80% repair loop in `capEasyAndRepairShare` (keep the E caps, rename it `capEasyRuns`). Labels: `PLAN_WEEKS` `[DANIELS p300–309, p334–335: 12-week minimum (Phases II–IV ≥ 4 weeks); 26 = 4-week-cycle plan length]`; `VOLUME.stepEveryWeeks` `[DANIELS p85, p302]`; `peakCapKm` comment adds "HM ≤ 129 km [DANIELS p302] never binds: the caps are lower".

- [ ] **Step 4: Run the three checks** — `npm test`, `npm run typecheck`, `npm run lint`. Expected: all pass. FM spot cases in `generate.test.ts` whose numbers moved because of the 4-week step are updated to the new values, each with a one-line reason in the test name or a comment.

- [ ] **Step 5: Propose commit** — `refactor(core): drop the 10% rule, 80% easy rule and mid-plan test; 12–26 weeks; step every 4 weeks`

---

### Task 2: Shared session limits and templates (ch.4 Fig 4.1, p354)

**Files:**
- Modify: `packages/core/src/rules.ts`, `packages/core/src/plan/{types,limits,templates,generate,validate}.ts`
- Test: `packages/core/test/plan/{limits,templates,generate,validate}.test.ts`

**Interfaces:**
- Produces:
  - `Step` gains `recoveryS?: number` (standing or jogging rest by time; `recoveryM` stays for jog by distance).
  - `zoneLimitKm(zone, weekKm, paceSecPerKm)`: M = week ≥ 64 km ? min(20%, 29 km) : 30%, and ≤ 110 min; T = min(10%, 24 km); I = min(8%, 10 km); R = min(5%, 8 km).
  - `repLengthM(zone: 'I' | 'R', paceSecPerKm: number): number` — I 1000 m, or 400 m when 1000 m takes > 300 s; R 400 m, or 200 m when 400 m takes > 120 s.
  - `kmForMinutes(minutes: number, paceSecPerKm: number): number` — rounded **up** to 0.5 km.
  - `minEasyRunKm(eSlowSecPerKm: number): number` = `kmForMinutes(30, eSlow)`.
  - `qualitySession(zone: QualityZone, fastKm: number, paces: ZonePaces): Step[]` (takes all paces now).
  - `wrapQ(main: Step[], paces: ZonePaces): Step[]` — warm-up and cool-down of `kmForMinutes(10, paces.E.slow)` each. **Only quality sessions get them** (owner 2026-12-14): E runs, E + strides, long runs, the E + strides fallback of a Q below its floor, and race-week E runs are plain E with no warm-up or cool-down.
  - `strides(count: 6 | 10): Step` — `{ zone: 'R', durationS: 20, repeat: count }`.
- Removed: `overSplitT`, `QUALITY_LIMITS.T.maxSplitMinutes`, `SESSION_TEMPLATES.minEasyRunKm/warmupM/cooldownM`.

Rules in `rules.ts` (labels): `QUALITY_LIMITS` `[DANIELS Fig 4.1, p88, p354]`; `T.maxContinuousMinutes: 20`, `T.maxKm: 24`, `T.restSPerRep: 60` with rep 1600 m `[DANIELS Fig 4.1: cruise reps, 1 min rest per 5–6 min; p303]`; `REP_CAPS = { I: { maxS: 300, longM: 1000, shortM: 400 }, R: { maxS: 120, longM: 400, shortM: 200 } }` `[DANIELS Fig 4.1 rep caps; Table 5.2 blanks]`; `EASY = { minMinutes: 30, roundKm: 0.5 }` `[DANIELS p83 Fig 4.1]`; `WARMUP_MINUTES = 10` `[CHOSEN within the book's sessions, spec 7.3]`; strides `{ count: 6, phaseICount: 10, durationS: 20 }` `[DANIELS p300–302, p320, p355]`.

Shapes of `qualitySession` (FM uses it until 2e; HM sessions in Task 3 build on the same pieces):
- R: reps of `repLengthM('R', R)`, count = floor(fastKm / rep), jog `recoveryM` = rep.
- I: reps of `repLengthM('I', I)`, count = floor(fastKm / rep), `recoveryS` = rep time floored to 30 s (jog ≤ rep time).
- T: continuous when fastKm × T ≤ 20 min (rounded down to 0.5 km); else 1600 m reps, count = floor(fastKm / 1.6), `recoveryS` 60.

- [ ] **Step 1: Write the failing tests**
  - `limits.test.ts`: `zoneLimitKm('M', 50, 300)` = 15 (30%); `zoneLimitKm('M', 80, 300)` = 16; `zoneLimitKm('M', 200, 240)` = 27.5 (110 min); `zoneLimitKm('T', 300, 200)` = 24; `repLengthM('I', 299)` = 1000, `repLengthM('I', 301)` = 400; `repLengthM('R', 299)` = 400, `repLengthM('R', 301)` = 200; `kmForMinutes(30, 447)` = 4.5 (4.02 → up); `minEasyRunKm(pacesForVdot(30).E.slow)` ≥ 30 min at that pace.
  - `templates.test.ts`: `qualitySession('I', 6, pacesForVdot(30))` uses 400 m reps; at VDOT 50 uses 1000 m reps with `recoveryS` ≤ rep time; `qualitySession('T', 3, …)` at VDOT 50 is one continuous step of ≤ 20 min; `qualitySession('T', 8, …)` is 5 × 1600 m, `recoveryS` 60; warm-up and cool-down are each ≥ 10 min at E slow.
  - `validate.test.ts`: a T session of 25 min continuous gives `qualityLimit`; M of 16 km in a 50 km week is allowed, 16 km in an 80 km week too, 17 km in 80 km gives `qualityLimit`.
  - `generate.test.ts`: in every grid plan, every E run ≥ `minEasyRunKm(E.slow)` − 1e-6.
  - `generate.test.ts`: in every grid plan, sessions of kind `easy` and `long` hold no warm-up/cool-down: an `easy` session is one E step (plus strides), a plain `long` session one E step.

- [ ] **Step 2: Run and watch them fail** — `npm test`. Expected: missing exports and old limits.

- [ ] **Step 3: Implement** the interfaces above; `validatePlan`'s `qualityLimit` uses `zoneLimitKm` plus "any continuous T step > 20 min". The FM generator's `easyFill` and E caps use `minEasyRunKm(paces.E.slow)`.

- [ ] **Step 4: Run the three checks.** Expected: all pass.

- [ ] **Step 5: Propose commit** — `feat(core): book session limits, rep length by VDOT, 30-min E minimum, 10-min warm-up`

---

### Task 3: HM session builders

**Files:**
- Create: `packages/core/src/plan/hm/sessions.ts`
- Modify: `packages/core/src/rules.ts` (`HM_SESSIONS`), `packages/core/src/plan/index.ts`
- Test: `packages/core/test/plan/hm/sessions.test.ts`

**Interfaces:**
- Consumes: Task 2 helpers.
- Produces:
  - `type HmCode = 'L' | 'M' | 'R' | 'TR' | 'T' | 'TcR' | 'H' | 'I' | 'MTM' | 'TET' | 'ET' | 'EMT' | 'TIR' | 'L22' | 'T5' | 'M60' | 'T10' | 'E90'`
  - `type HmCtx = { weekKm: number; paces: ZonePaces; vdot: number; longCapKm: number }` — `longCapKm` is the week's long-run cap (Task 5 computes it).
  - `hmSession(code: HmCode, ctx: HmCtx): { kind: 'long' | 'quality' | 'easy'; steps: Step[] }` — `easy` means the E + strides fallback (or the plain long run for L-day codes, decision 4). Warm-up and cool-down only in `quality` sessions: the E + strides fallback is a plain E run (no wu/cd), and its km joins the week's E fill like any E day.

Sizes (all [DANIELS] limits from Task 2 unless marked; "cap" = `zoneLimitKm` for the week; floors T 3 / I 2.4 / R 1.6 km [CHOSEN]):

| Code | Session | Size | Below floor / minimum |
| --- | --- | --- | --- |
| L | long E run | `longCapKm` (≤ min(25%, 120 min at E slow), ≤ 110% recent longest; Task 5) | — |
| L22 | last long run | min(`longCapKm`, 20% week, 110 min at E slow) [DANIELS Ch.13 wk 22] | — |
| M | wu + M + cd | M km = min(10% week, M cap) [DANIELS p303] | M < 6 km → E + strides (owner 5.8) |
| M60 | wu + M + cd | min(60 min at M, M cap) [DANIELS Ch.13 wk 22] | < 6 km → E + strides |
| R | wu + R reps + cd | R cap | < 1.6 km → E + strides |
| TR | wu + T reps + R 200 m reps (jog 200 m) + cd | T ½ cap, R ½ cap [DANIELS p308 combo] | part below its floor is dropped; both → E + strides [CHOSEN] |
| T | wu + T 1600 m reps, 60 s rest + cd | T cap | < 3 km → E + strides |
| TcR | wu + continuous T + R 200 m reps + cd | T = min(20 min, ½ T cap); R ½ cap | as TR |
| H | wu + I-effort reps by time + cd | reps 3 min, `recoveryS` 120 [DANIELS p306 limits; rep/jog CHOSEN within them]; total time ≤ time of min(10 km, 8% week) at 5K race pace (`raceTimeForVdot(5000, vdot) / 5` per km) | reps × 3 min at I pace < 2.4 km → E + strides |
| I | wu + I reps + cd | Task 2 I shape at I cap | < 2.4 km → E + strides |
| MTM | long: E 10 min, M ½, T 5 min (60 s rest each side), M ½ | M total = min(M cap, 60 min at M); total ≤ `longCapKm` (shrink M) [DANIELS Ch.13 wk 19] | M total < 6 km → plain L (decision 4) |
| TET | wu + T reps ×2 blocks + E + T reps ×2 + cd | T total = T cap, reps of ≤ 10 min, 60 s rest; middle E = min(60 min, `longCapKm`) [Ch.13 wk 19] | T < 3 km → E + strides |
| ET | E then T reps + cd | E = min(60 min, `longCapKm`), T = T cap in reps ≤ 10 min [Ch.13 wk 20] | T < 3 km → E + strides |
| EMT | long: E 45 min, M, T continuous | M = min(30 min at M, M cap); T = min(20 min, ½ T cap); total ≤ `longCapKm` (shrink E first) [Ch.13 wk 21] | M < 6 km → plain L |
| TIR | wu + T + I + R + cd | each ⅓ of its cap [DANIELS p308] | part below floor dropped; all → E + strides |
| T5 | wu + T reps by time 5 min, 60 s rest + cd | T cap [Ch.13 wk 22] | < 3 km → E + strides |
| T10 | wu + T reps by time 10 min, 60 s rest + cd | min(30 min at T, T cap) [Ch.13 wk 23] | < 3 km → E + strides |
| E90 | E run | min(90 min, `longCapKm`) at E slow, rounded down 0.5 km [Ch.13 wk 23] | — |

Time-based reps are stored as `durationS` steps; their km (for week totals and limits) is duration ÷ pace. Add `stepKm` support for `durationS` with a pace: steps carry `distanceM` computed at creation (`Math.round(duration / pace × 1000)`) alongside `durationS`, so `sessionKm` keeps working unchanged.

- [ ] **Step 1: Write the failing tests** — for a 60 km week at VDOT 50 (`longCapKm` = 15) and a 20 km week at VDOT 30 (`longCapKm` = 5), per code: kind; fast km of each zone ≤ its cap (+1e-6); combo parts ≤ their share; fallback cases (`M` at 50 km → `easy` with strides and no warm-up/cool-down step; `MTM` at 40 km → `long` with only E; `TIR` at 20 km → `easy`); rep lengths at VDOT 30 (I 400 m, R 200 m); every continuous T step ≤ 20 min; `H` total time ≤ time of min(10 km, 8%) at 5K pace; `E90` ≤ 90 min and ≤ `longCapKm`.
- [ ] **Step 2: Run and watch them fail.** Expected: module not found.
- [ ] **Step 3: Implement** `hmSession` with the table above; constants in `HM_SESSIONS` in `rules.ts` with the labels shown.
- [ ] **Step 4: Run the three checks.**
- [ ] **Step 5: Propose commit** — `feat(core): HM session builders sized by the book's limits`

---

### Task 4: HM week pattern and fitting to 12–26 weeks

**Files:**
- Create: `packages/core/src/plan/hm/pattern.ts`
- Modify: `packages/core/src/rules.ts` (`HM_WEEKS`, `HM_FIT`)
- Test: `packages/core/test/plan/hm/pattern.test.ts`

**Interfaces:**
- Produces:
  - `HM_WEEKS: Record<number, HmWeekSpec>` for native weeks 1–24, where `HmWeekSpec = { phase: 'I' | 'II' | 'III' | 'IV'; fromLong: [offset: number, code: HmCode][]; fromRace?: [daysBefore: number, code: HmCode][] }`.
  - `hmPhaseLengths(n: number): { I: number; II: number; III: number; IV: number }` — sums to `n`.
  - `hmNativeWeek(n: number, index: number): number` — native week (1–24) for plan week `index` (1..n); base weeks map to native week 1.

**HM week table (owner approval needed).** Offsets count from the long-run day (book: Sunday). Days not listed are E or rest. Strides: Phase I 10 strides on 3 E days; weeks 7–21 6 strides on 2 E days; none from week 22 [DANIELS p300–302, Ch.13 wk 22].

| Native week | Phase | Long-run day | Other Q (offset: code) | Source |
| --- | --- | --- | --- | --- |
| 1–6 | I | L | — | p300–302 |
| 7, 8, 10, 11 | II | L | +2: R, +5: TR | Table 13.1 |
| 9, 12 | II | M | +2: R, +5: TR | Table 13.1 |
| 13, 15, 17 | III | L | +3: H (13, 15) / I (17), +4: T | Table 13.2 |
| 14, 16, 18 | III | M | +3: I (14) / H (16, 18), +4: TcR | Table 13.2 |
| 19 | IV | MTM | +4: TET | Table 13.3 |
| 20 | IV | L | +4: ET | Table 13.3 |
| 21 | IV | EMT | +4: TIR | Table 13.3 |
| 22 | IV | — | days before race: 20: L22, 17: T5, 14: M60 | Table 13.3 |
| 23 | IV | — | days before race: 10: T10, 7: E90 | Table 13.3 |
| 24 | IV | — | days before race: 6: E 45 min, 5: E 45 min, 4: T 3 × 1600 m (120 s rest), 3: E 40 min, 2: E 30 min, 1: E 30 min, 0: race | Table 13.3, p308–309 |

Book quirks not encoded (my calls): week 9's shifted days (Wed/Sat) use the standard days; week 10's 90-min long run uses the normal cap; the "set" (200/200/400 R) is plain R reps.

**Fitting** [DANIELS p300, p303, p306, p309; order CHOSEN]:
- n ≥ 18: II, III, IV = 6 each, I = n − 18 (weeks beyond 24 are more Phase I, which is base running).
- n < 18: I = 0; take weeks from II, III, IV in turn (II first) until the sum is n, each ≥ 4. Each phase keeps its **last** native weeks (IV keeps 21–24 at n = 12).
- n = 12 → II 9–12, III 15–18, IV 21–24. n = 15 → 5/5/5. n = 17 → II 5, III 6, IV 6.

- [ ] **Step 1: Write the failing tests** — `hmPhaseLengths` for n = 12, 15, 17, 18, 24, 26 as above; `hmNativeWeek(24, k) === k`; `hmNativeWeek(26, 1) === 1` and `hmNativeWeek(26, 26) === 24`; `hmNativeWeek(12, 1) === 9`, `(12, 5) === 15`, `(12, 9) === 21`; every `HM_WEEKS` offset is 1–6 and no two sessions of one week share a day; weeks 22–24 have no strides flag.
- [ ] **Step 2: Run and watch them fail.**
- [ ] **Step 3: Implement** with the table in `rules.ts` (label each row group with its book table) and the fitting in `pattern.ts`.
- [ ] **Step 4: Run the three checks.**
- [ ] **Step 5: Propose commit** — `feat(core): HM week pattern (ch.13) and fitting to 12–26 weeks`

---

### Task 5: Validation per goal, HM generator, warnings

**Files:**
- Create: `packages/core/src/plan/hm/generate.ts`, `packages/core/src/plan/hm/calendar.ts`
- Modify: `packages/core/src/plan/{generate,validate,limits,goal}.ts`, `packages/core/src/rules.ts`
- Test: `packages/core/test/plan/hm/generate.test.ts`, `packages/core/test/plan/{validate,goal,limits}.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces:
  - `raceCalendar(today, raceDate): PlanCalendar` — 7-day weeks ending on race day; leftover days at the start form week 0 (< 4 days) or a partial week 1, as `planCalendar` does.
  - `longRunKm({ goal, weekKm, eSlowSecPerKm, longestRecentKm })` — HM: min(25%, 120 min at E slow); FM unchanged; both ≤ 110% recent longest, rounded down 0.5 km. `LONG_RUN.hm = { maxShare: 0.25, maxMinutes: 120 }` `[DANIELS Ch.13 p303+]`.
  - `generateHmPlan(input: PlanInput): Plan`; `generatePlan` calls it when `goal === 'HM'`.
  - `MinimumCheck.warn` gains `'hmFewRuns'` (3–4 runs, "sách khuyên từ 5 buổi") and `'hmNoPhaseI'` (n ≤ 18 and not (≥ 5 runs and ≥ 48 km/week); the "consistent ≥ 4 weeks" part joins in Plan 3a when the profile asks it).

Generator rules:
- **Volume:** staircase (`levelAt`) through Phase I (and base) and Phase II; P = the level of the last Phase II week; Phase III and native weeks 19–22 hold P; week 23 = floor(0.85 × P) [CHOSEN, decision 3]; race week = its sessions (minutes at E slow). Partial week 1 is scaled by days, as today. Week 0: E only, as today.
- **Days:** weeks 1–21 place the long-run-day code on `input.longRunDay` and `fromLong` codes at their offsets, wrapping inside the week; weeks 22–24 place `fromRace` codes by days before the race (decision 2). A code that would land outside the plan (before today) is skipped.
- **Runs per week:** 5–6 runs: all codes, the rest E. 4 runs: long-run-day code + 2 Q + 1 E; in Phase III the `+4` code moves to `+5` so a non-Q day sits between the two Q [CHOSEN, owner 3–4 runs rule]. 3 runs: long-run-day code + the T-type code of the week (TR, T, TcR, TET, ET, TIR; week 22: T5; week 23: T10) + 1 E. Race week with < 6 runs: keep T and the race, then E days in the order 6, 5, 3, 1, 2 days before.
- **E runs:** fill week km − other sessions, even split rounded down 0.5 km, each ≥ `minEasyRunKm(E.slow)` (else drop runs), each ≤ the week's long run (else the last long run, else the input's longest run). Rest days by `DAY_PATTERN.restOrder`.
- **Across week boundaries:** a non-long Q the day after or before a hard day of the next/previous week becomes E of the same km (today's `breakAdjacentQ`). Inside a week the book's pairs (Phase III +3/+4) stay.

Validation changes (`validatePlan`):
- `qualityPerWeek`: HM max = 3 (5–6 runs), 3 (4 runs, counting the long-run-day code), 2 (3 runs); a long-run-day code counts when it holds M or T. FM unchanged.
- `qSpacing`: FM only (the HM book days have Q on consecutive days).
- `longRunCap`: uses the goal-aware `longRunKm`.

- [ ] **Step 1: Write the failing tests**
  - Grid: `goal: 'HM'` × runs 3–6 × n 12/16/20/24/26 × current km 10/30/60/90 × long-run day Sat/Sun × starts (Mon, Thu, Sun) × VDOT 30/70 → `validatePlan` is `[]`, no two sessions on one date, every E ≥ 30 min at E slow, last session is the race on `raceDate`.
  - Spot, n = 24, 5 runs, 50 km, Sunday race and long run, VDOT 50: native week 7 has L on Sunday, R two days later, TR five days later; week 13 has H and T on consecutive days; week 22's long run is 20 days before the race and ≤ 110 min at E slow; no strides in the last 3 weeks; the 6 days before the race hold no long run.
  - Saturday race with Saturday long run (Review Focus 1): validate `[]`; no long run in the 6 days before the race.
  - 4 runs, Phase III week: the two Q are not on consecutive days. 3 runs: one Q besides the long-run day.
  - 10 km/week, 3 runs: every Q becomes E + strides or a plain long run; validate `[]`.
  - `checkMinimums`: HM 4 runs → `hmFewRuns`; HM n = 16, 5 runs, 40 km → `hmNoPhaseI`; n = 16, 5 runs, 50 km → no `hmNoPhaseI`.
  - `validatePlan` HM: a Phase III week with Q on consecutive days gives no `qSpacing`; an FM week with the same gives `qSpacing`.
- [ ] **Step 2: Run and watch them fail.**
- [ ] **Step 3: Implement** the generator and validation changes. The old HM path in `generate.ts` (HM long-run T, `hmPhaseIVIShare`, HM taper %) is deleted; FM keeps its path.
- [ ] **Step 4: Run the three checks.** Also print one generated 24-week HM plan (VDOT 50, 50 km, 5 runs) to the task log and read it week by week against the table in Task 4.
- [ ] **Step 5: Propose commit** — `feat(core): HM plan from chapter 13 (race-anchored weeks, book days, 3–6 runs)`

---

### Task 6: Docs

**Files:** `docs/spec.md` (7.3 status line: "HM follows ch.13 since Plan 2d; FM still the v0.2 generator until Plan 2e"; 7.2 race date 12–26 weeks if not already), `docs/research/daniels-rules.md` (header: the book is now in hand, see the 2026-12-14 section; ch.13 rules with page numbers; the HM week-table decisions 2–6 above), `docs/superpowers/plans/2026-12-11-pace-plan-roadmap-and-foundation.md` (2c done, 2d status), `docs/superpowers/plans/2026-12-14-plan-2c-book-paces.md` (status: done, PR #29).

- [ ] **Step 1:** Edit the files above; no book table or workout text copied.
- [ ] **Step 2:** `npm run lint` (markdown is not linted; this checks nothing else broke). Expected: pass.
- [ ] **Step 3: Propose commit** — `docs: plan 2d status, ch.13 rules, spec 7.3 status`

---

## Self-review notes

- Spec coverage: 5.2 rows → Tasks 1–2 (10% / 80% / test removed, step 4 weeks, limits, rep length, E min, warm-up, strides) and Task 5 (HM long run, 3–4 runs, after-race rule kept in core). 5.3 → Tasks 1, 4. 5.5 HM → Tasks 3–5. Training-block VDOT, plan suggestion, FM plans, walk steps, race slots → Plan 2e. Profile fields and "longest run in 6 weeks" → Plan 3a.
- Not in this plan: FM Q spacing "2–3 E days" and FM 15-min warm-up (Plan 2e rewrites FM).
