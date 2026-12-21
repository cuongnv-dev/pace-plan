# Plan 2g: Half marathon as close to the book as possible

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** built 2026-12-21, approved by the owner the same day. Revised 2026-12-21 after the owner asked to stay as close to the book as possible.

**Goal:** the half marathon plan follows Tables 13.1–13.3 day by day: the book's order, the book's weekdays, and the printed amounts uncut; a runner can choose 7 runs a week, as the tables have.

**Architecture:** put all book weeks on one line of dates counted back from the last long run, then cut that line into calendar weeks (today each calendar week wraps one book week inside itself, which reverses the order). `hmSession` runs a cell that prints its amount as printed, and uses the book's limits only where the cell leaves the amount open.

**Tech Stack:** TypeScript, Vitest (`packages/core`), jest-expo (`apps/mobile`). No new dependency, no database change.

**Spec:** `docs/spec.md` section 7.3; book Ch.13 p300–311, Tables 13.1–13.3.

## Global Constraints

- The book wins where it has a rule; our own rules are [CHOSEN] and only fill gaps (owner 2026-12-14).
- Every threshold lives in `packages/core/src/rules.ts` with its source label.
- Tests first. Before done: `npm test`, `npm run typecheck`, `npm run lint` all pass.
- Do not commit book text, photos or notes.
- FM plans must not change: their tests stay untouched.

## What changes

| # | Today | New | Book |
| --- | --- | --- | --- |
| 1 | Each calendar week wraps one book week, so with a Sunday race week 21 runs T + I + R before E + M + T | Book weeks run in order. The last long run is on the runner's long-run day, the last one at least 20 days before the race; weeks 1–21 count back from it | Table 13.3: 20 days before a Saturday race, 21 before a Sunday race |
| 2 | Weeks 22–24 count days back from the race | With a Sunday race every session keeps the book's weekday (T on Tuesday of race week, not Wednesday) | Race "today or tomorrow", p311 |
| 3 | Printed amounts cut by 10% T, 20% M, 25% long run | From a 48 km peak, printed amounts run as printed: weeks 9, 14, 16, 18, 19, 20 (Thu), 21, 22 (60 min M), 23, 24 | Tables; 48 km/week is the book's bar for Phase II, p300 |
| 4 | Weeks 8 and 11: 1 × 3200 m T; week 17: 2 × 1600 m T (half the limit) | 2 × 3200 m; 4 × 1600 m, still at most 10% of the week | "Repeat"; broken T at least 6 km and at most 10%, p303 |
| 5 | Long run at most 110% of the longest recent run | Rule removed for HM. 25% of the week and 120 min stay; 150 min in Phase I | p301, p303. The 110% rule is not in the book; FM dropped it in Plan 2f |
| 6 | 3–6 runs a week | 3–7 for HM | All tables have 7 days; p301: 6–7 days if possible |
| 7 | An E run is capped by the last long run when its week has none | Capped by the long run the book allows that week (25%, 120 min) | p303 |

The easy running I proposed to add to the M day is **dropped**: the book prints only the M km and puts the other km on the E days. With 7 runs the E days get shorter the way the book does it.

**Cells that leave the amount open** keep the book's limits: L (25%, 120 / 90 / 110 min, 20% in week 22), M day (10%, at least 6 km), R (5%, 8 km), I and H (8%, 10 km), broken T (10%).

**When the printed amounts do not apply:** a peak under 48 km/week, or a calendar week where the printed sessions plus one 30-min E run are longer than the week's km. That week uses the sizes of today. Example: 32 km/week with 5 runs has a 48 km peak, but week 23 is too small for the 90-min E run plus 30 min of T, so its T session stays an E run as it is today.

**Open reading, decided here:** p308 says a T + R session uses half of each amount. It stands in the Phase IV introduction, so it is not applied to weeks 8, 11 and 17.

## Still ours, because the book is silent

Rest days with fewer than 7 runs; what 3 and 4 runs keep; which book weeks stay in a plan under 24 weeks (the last ones of each phase, at least 4); 10 min warm-up and cool-down; week 23 at 85% of the peak; an E run not longer than its week's long run. One new case: more than 3 Q in one calendar week (2 with 3 runs) where two phases meet, then the earliest one that is not the long-run-day session becomes an E day.

## What the runner sees

Scratch copy, Sunday race and long run. T = threshold km.

| Runner | T in the plan | T in race week | Longest E / Sunday run, M weeks |
| --- | --- | --- | --- |
| 30 km, 4 runs, 24 weeks, VDOT 40 (peak 42) | 50.7 → 55.5 | 0 → 3.2 | no M days |
| 50 km, 5 runs, 24 weeks, VDOT 45 | 76.5 → 94.2 | 0 → 4.8 | 16.5 / 10.5, same |
| 65 km, 5 runs, 18 weeks, VDOT 45 | 78.4 → 98.1 | 0 → 4.8 | 18 / 11, same |
| 89 km, 6 runs, 13 weeks, VDOT 50 | 64.8 → 74.0 | 3.2 → 4.8 | 18.5 / 12.5, same |
| 89 km, **7 runs**, 13 weeks, VDOT 50 | 74.0 | 4.8 | 13.5 / 12.5 |

Checked on 20,160 plans (3–7 runs, 30–120 km/week, 12–26 weeks, VDOT 30–70, four race days, four long-run days): all valid, never T + I + R before E + M + T, never three hard days in a row. With 7 runs and a Sunday long run, weeks 19–24 match Table 13.3 on every weekday for Saturday and Sunday races.

## Review Focus

1. Race on a Monday or Thursday, or a long-run day in midweek: valid, at least 3 runs a week.
2. A plan that starts in the middle of a week: nothing before today, one session a day.
3. Peak just under and just over 48 km: 47 km keeps today's sizes, 48 km prints where the week has room.
4. A fast runner with few km (VDOT 70, 50 km/week): the week falls back to today's sizes and does not pass its km.
5. The runner picks 7 runs for HM, goes back and chooses FM: the form shows 6 and the FM plan is created.

## Tasks

### Task 1: Book weeks on one line of dates

**Files:**
- Modify: `packages/core/src/plan/hm/generate.ts`, `packages/core/src/plan/validate.ts`, `packages/core/src/rules.ts`
- Test: `packages/core/test/plan/hm/generate.test.ts`, `packages/core/test/plan/validate.test.ts`

**Interfaces:**
- Consumes: `hmNativeWeek(n, index)`, `HM_WEEKS`, `HM_RUNS`, `HM_Q_PER_WEEK`.
- Produces: `placeCodes(n: number, input: PlanInput): Placed[]`, `Placed = { date: IsoDate; code: HmDayCode; native: number; long: boolean }`, sorted by date; `HM_RUNS.lastLongMinDaysBeforeRace = 20`.

- [ ] **Step 1: Failing tests** in `generate.test.ts`

```ts
describe('book order and weekdays', () => {
  const cases = [['2027-05-30', 6], ['2027-05-30', 5], ['2027-05-29', 5], ['2027-05-29', 6]] as const; // Sun, Sat races
  it.each(cases)('race %s, long-run day %i: EMT, TIR 4 days later, the last long run 7 days after EMT', (raceDate, longRunDay) => {
    const all = sessions(generatePlan({ ...base, raceDate, longRunDay, runsPerWeek: 6, currentKmPerWeek: 70, longestRunKm: 18 }));
    const emt = all.find((s) => s.kind === 'long' && s.steps.at(-1)?.zone === 'T');
    const tir = all.find((s) => s.kind === 'quality' && zoneKm(s, 'I') > 0 && zoneKm(s, 'R') > 0 && zoneKm(s, 'T') > 0);
    expect(daysBetween(emt?.date ?? '', tir?.date ?? '')).toBe(4);
    const last = all.find((s) => s.kind === 'long' && s.date > (tir?.date ?? ''));
    expect(daysBetween(emt?.date ?? '', last?.date ?? '')).toBe(7);
    expect(weekday(last?.date ?? '')).toBe(longRunDay);
  });

  it.each(['2027-05-29', '2027-05-30'])('race %s: weeks 22–24 on the weekdays of Table 13.3', (raceDate) => {
    const p = generatePlan({ ...base, raceDate, runsPerWeek: 6, currentKmPerWeek: 70, longestRunKm: 18 });
    const sat = weekday(raceDate) === 6 ? addDays(raceDate, -1) : raceDate; // Saturday of book week 24
    const kind = (d: number) => on(p, addDays(sat, -d))?.kind;
    expect([20, 17, 14, 10, 7, 4].map(kind)).toEqual(['long', 'quality', 'quality', 'quality', 'long', 'quality']);
  });
});
```

  In the grid test: add long-run days 0 and 2; assert no three hard days in a row, and no `quality` session in a week with the Phase I label. In `validate.test.ts`: an HM week with R on Wednesday, T + R on Saturday and the long run on Sunday is valid (book weeks 9–10); the same week in an FM plan still gives `q2Spacing`.

- [ ] **Step 2:** `npx vitest run test/plan` in `packages/core`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - Last long run `l22` = the last `input.longRunDay` on or before `raceDate − 20`.
  - Plan week `i` with a `fromLong` spec: first day = `l22 − 7 × (n − 2 − i)`; each code at first day + offset, no wrap. Keep the 4-run shift (+4 → +5 in Phase III) and the 3-run filter.
  - Weeks 22–24: `L22` on `l22`, the race on its date, every other code at `raceDate − d`, and one day earlier when the race is on a Sunday.
  - `stridesOn` uses the same dates; `addStridesNear` runs per calendar week.
  - A calendar week takes the codes inside its dates, then applies the Q limit (see "Still ours"). Its `phase` is the phase of its first Q, else of its book week.
  - The rest-day pattern starts from the week's `input.longRunDay`.
  - `validatePlan`: `q2Spacing` only for FM; an E run in the 7 days before an HM race is exempt from `easyLongerThanLong`.
- [ ] **Step 4: Delete** `breakQAcrossWeeks`, `HM_RUNS.week21` and their comments.
- [ ] **Step 5:** Update the tests that pin the old date of a session (`week 7`, `week 21`, `week 22`, `race week`, `strides on the days the book marks`). Change a date or week index only; a size that changes here is a bug.
- [ ] **Step 6:** `npx vitest run test/plan`. Expected: PASS.
- [ ] **Step 7:** Commit `fix(core): keep the book's order and weekdays in half marathon plans`.

### Task 2: Printed amounts as printed

**Files:**
- Modify: `packages/core/src/plan/hm/sessions.ts`, `hm/generate.ts`, `limits.ts`, `validate.ts`, `goal.ts`, `rules.ts`, `apps/mobile/src/i18n/vi.ts`
- Test: `packages/core/test/plan/hm/sessions.test.ts`, `hm/generate.test.ts`, `validate.test.ts`, `limits.test.ts`, `goal.test.ts`, `apps/mobile/src/screens/runner-profile/__tests__/runnerProfile.logic.test.ts`

**Interfaces:**
- Produces: `HmCtx` gains `printed: boolean`; `HM_SESSIONS.printedFromPeakKm = 48`; `HM_SESSIONS.t.t56Km = { min: 5, max: 6 }`; `HM_SESSIONS.t.repeatMinKm = 6`; `LONG_RUN.hm.phaseIMaxMinutes = 150`; `longRunKm` takes `hmPhaseI?: boolean`. Removed: `HM_SESSIONS.combo.tShare` for `T3200R` and `T1600R`, `hmLongRunTooShort`.

- [ ] **Step 1: Failing tests.** VDOT 52 at 50 km/week with `printed: true`, main steps:

| Code | Steps |
| --- | --- |
| `T56R` | T 5000 m; 4 × 200 R |
| `T20R6` / `T20R4` | T 1200 s; 6 / 4 × 200 R |
| `TIR` | 3 × T 300 s, rest 60; 3 × I 180 s, jog 120; 3 × 400 R, jog 400 m |
| `TET` | 2 × T 600 s, rest 60; E 11 km; 2 × T 600 s, rest 60 |
| `ET` | E 11 km; T 1200 s; E 1 km; T 600 s; E 1 km; T 300 s; E 2 km |
| `T10` | 2 × T 600 s, rest 120; 2 × T 300 s, rest 60 |
| `M60` | M 13.5 km |
| `E90` | `long`, E 16.5 km |
| `T1600x3` | 3 × 1600 T, rest 120 |
| `MTM` | `long`, E 2 km; M 6.5 km; T 300 s; M 6.5 km |
| `EMT` | `long`, E 8 km; M 6.5 km; T 1200 s |

  Open counts, VDOT 52: `T3200R` 2 reps at 80 km and 1 at 50 km; `T1600R` 4 reps at 80 km and 3 at 50 km. With `printed: false` every printed cell keeps its present size (the existing tests, with `printed: false`).

  `generate.test.ts`: with 5 runs at VDOT 50, 31 km/week (peak 47) keeps week 21's long run E + M without T, and 32 km/week (peak 48) prints `EMT` (E 8 km; M 6.5 km; T 1200 s); VDOT 70 at 50 km/week stays valid and no week passes its km; race week has 3 × 1600 m from a 48 km peak and 2 from 32 km. `limits.test.ts`: HM long run is 25% / 120 min (Phase I: 150 min) whatever the longest recent run is; FM 5-week cycle and Basic keep the 110% rule. `goal.test.ts`: a 6.5 km longest run no longer blocks HM.

- [ ] **Step 2:** Run. Expected: FAIL with the old sizes.
- [ ] **Step 3: Implement.**
  - `hmSession`: when `printed`, the cells above run as listed; `T56R` is the 20-min distance held between 5 and 6 km. Other cells, and all cells when not `printed`, use the limits.
  - `T3200R`, `T1600R`: `ceil(repeatMinKm × 1000 / repM)` reps, cut by 10% of the week.
  - `generateHmPlan`: `printed` per calendar week = peak ≥ 48 km and (race week, or printed sessions + `minEasyRunKm` ≤ week km). Race week sizes T from the peak.
  - `longRunKm` for HM: no 110% rule. Remove the `longestRunKm` cut of a short first week and the `hmLongRunTooShort` block with its text.
  - `validatePlan`, HM with a peak ≥ 48 km: T up to 40 min, M up to 60 min and I up to 9 min stand over the zone limits; a continuous T up to 5 km stands over 20 min; a long run with M, or an E run of at most 90 min, stands over the long-run cap; `sessionsOverWeek` also applies. Race week checks T against `peakKm`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(core): run half marathon sessions as the book prints them`.

### Task 3: 7 runs a week for the half marathon

**Files:**
- Modify: `packages/core/src/plan/types.ts`, `input.ts`, `rules.ts`; `apps/mobile/src/screens/runner-profile/useRunnerProfileScreen.ts`
- Test: `packages/core/test/plan/input.test.ts`, `hm/generate.test.ts`; `RunnerProfileScreen.test.tsx`

**Interfaces:**
- Produces: `RunsPerWeek = 3 | 4 | 5 | 6 | 7`; `PLAN_INPUT_LIMITS.runsPerWeek = { min: 3, max: { HM: 7, FM: 6 } }`.

- [ ] **Step 1: Failing tests.** Core: 7 runs is valid for HM and gives `runsOutOfRange` for FM. An HM plan with 7 runs has a session on all 7 days of every full week before race week, and weeks 19–21 have strides 8 on Monday (and 6 on Friday in weeks 19–20). App: the HM form offers 3 to 7; the FM form offers 3 to 6; a draft with 7 runs opened for FM shows 6.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement.** The form's choices and the draft value are limited by the goal's maximum. `VOLUME.peakCapKm` is FM only: type it for 3–6 runs.
- [ ] **Step 4:** Run both workspaces' tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: allow 7 runs a week for the half marathon`.

### Task 4: Docs and full check

- [ ] Spec 5 (M1 step 4) and 7.2 (runs per week), 7.3 (placement, printed sizes, long run, `q2Spacing`); `docs/research/daniels-rules.md` Ch.13 line; comments of `LONG_RUN`, `HM_SESSIONS`, `HM_RUNS`, `PLAN_INPUT_LIMITS`.
- [ ] App tests whose HM sample plan changes: update the expected numbers only.
- [ ] `npm test`, `npm run typecheck`, `npm run lint`, then `npm run e2e --workspace apps/mobile`.
- [ ] On the simulator, create the owner's plan (race 21 Mar 2027, 89 km, Sunday) with 6 and with 7 runs and check the weeks of 15 Feb to 15 Mar against Table 13.3.
- [ ] Commit `docs: half marathon follows Tables 13.1–13.3`.

One branch, `feat/hm-book-weeks`, one PR into `develop`.

## Risks

- Saved plans do not change. The runner has to create the plan again after the update.
- Plans get harder: 9–25% more T over the plan for the four runners above. Week 19 has 40 min of T in one session from a 48 km peak.
- Without the 110% rule a runner whose longest run is short jumps to 25% of the week: 40 km/week and a 6 km longest run gives a 10 km long run in week 1.
- Slow runners get long continuous T: 5 km is 32 min at VDOT 30 (week 9).
- With 6 runs the long E days of M weeks stay (18.5 km for the 89 km runner). Only 7 runs, or fewer km, shortens them.
