# Plan 2f: Marathon sessions as the book prints them

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Status:** approved by the owner 2026-12-20 (fully by the book, without the 110% rule). Code done on `feat/fm-book-sessions`.

**Goal:** every marathon plan runs the sessions of its book table at their printed size; a plan that does not fit the runner's week is not offered.

**Why:** owner 2026-12-20, "all plans follow the book's sample plan first". Today the app cuts printed sessions with the general limits (T 10%, M 20% / 30%, I 8%, R 5% of the week). The tables pass those limits themselves, so the app breaks them: T keeps 31–57% of the book in the 4-week cycle (64–162 km/week) and 60–64% in Final 12 (100–113 km/week).

**Spec:** docs/spec.md section 7.3.

## Decisions

| # | Decision | Source |
| --- | --- | --- |
| 1 | 2Q, 4-week cycle, Final 12, Final 18 (km) and the last 3 weeks of the 5-week cycle: M, T, I, R pieces are never cut | Owner; Tables 14.3, 14.4, 14.7, 14.9 |
| 2 | Printed long runs: the printed km or minutes, at most 150 min. The 30% limit under 64 km/week goes | 150 min: p354 and most tables. Table 14.9 (Final 12) prints 32–35 km with no minutes; p354 decides there |
| 3 | The 110%-of-the-longest-recent-run rule goes for these plans and for Final 18 by time | It is not in the book. Consequence below |
| 4 | A plan is hidden (`cannotFit`) when a full week's printed sessions are longer than that week's km. No shortened version | Replaces the cut |
| 5 | Unchanged: Half marathon and the first weeks of the 5-week cycle (their tables print limits, not km), Basic (already by the book's minutes; keeps its 110% rule), week km = fraction × peak within the staircase | Tables 13.1–13.3, 14.2, 14.5 |

## What the runner sees

Lowest current km/week at which every printed week fits (measured on a scratch copy; VDOT 35–55, 5–6 runs, 12–26 weeks):

| Plan | Lowest km/week |
| --- | --- |
| 2Q | 40–50 |
| 4-week cycle | 41–56 |
| 5-week cycle | 32–45 |
| Final 12 | 63–95 |

Below that the plan is hidden. The choice screen then offers what fits; Basic is always offered.

Owner's own plan (Final 12, about 96 km/week now, VDOT 53): T on Wed 20 Jan 10.5 → 20.8 km, T on Wed 10 Feb 10.5 → 24.0 km, M + T on Wed 3 Feb 31.5 → 37.0 km. Long runs stay 27.5–28 km (150 min).

## Risks

- Sessions get much harder for some runners, for example 24 km of T in one session. The book calls Final 12 demanding.
- Without the 110% rule, a runner at 50 km/week whose longest run is 15 km gets a long run of up to 26.5 km in a 12-week 2Q plan (19.5 km with the rule).
- Slow runners get very long sessions, because the tables print km: at VDOT 30, up to 274 min (Final 12, 70 km/week) and 282 min (4-week cycle, 60 km/week, 26 weeks). M runs can pass the book's 110 min (112 min in 2Q at VDOT 45, 139 min in Final 12 at VDOT 35). Only Basic and Final 18 by time show a warning for that.
- A partial first week is not checked and can be heavy: 37 km of sessions in 4 days at 50 km/week in one case.
- Near the limit a plan can be hidden at one km value and offered just below it (2Q at 46 km/week, VDOT 45, 5 runs), where the peak moves to the next band.
- Saved plans do not change; a runner has to create a new plan.

## Tasks

### Task 1: Printed sessions stand (core)

**Files:** `packages/core/src/plan/fm/sessions.ts`, `fm/generate.ts`, `fm/basic.ts`, `fm/final18.ts`, `limits.ts`, `validate.ts`, `rules.ts`; tests in `packages/core/test/plan/fm/` and `validate.test.ts`.

- [x] Failing tests first:
  - every Q cell of Tables 14.3, 14.4, 14.7 and 14.9 gives its printed M, T, I and R km at any week km;
  - Final 12 week 6 Q2 holds 5 + 4 + 3 + 2 + 1 miles of T with 5, 4, 3 and 2 min of E between them;
  - a printed long run is min(printed km, printed minutes, 150 min), with no 30% and no 110% limit;
  - the 5-week cycle's first weeks and HM keep their limits (existing tests stay).
- [x] `fmSession`: remove the zone cuts, the floors, `cut`, `joinEasy` (the uncommitted leftover-jog fix: nothing is cut any more) and `byTime`.
- [x] `longRunKm`: for `LONG_RUN.printedPlans`, 150 min only. `generateFm`: remove the race-week shrink loop and the Final 18 time long-run loop, which only served the cuts.
- [x] `validatePlan`: zone limits apply to HM and to the 5-week cycle before its last 3 weeks only.
- [x] Change the tests that pin the old cuts, each to the printed value. Delete one only when the behavior it tests is gone.

### Task 2: Hide a plan that does not fit (core)

**Files:** `validate.ts`, `fm/suggest.ts`; tests `validate.test.ts`, `suggest.test.ts`, `generate.test.ts`.

- [x] Failing tests first: Final 12 at 50 km/week is hidden as `cannotFit`; 2Q at 60 km/week is offered; a first week shorter than 7 days is not checked; the race week is not checked.
- [x] New violation `sessionsOverWeek`: the Q and long sessions of a full week are longer than its km. `suggestFmPlan` already hides a plan with a violation.
- [x] Grid tests: every offered plan is valid (runs 3–6, 20–160 km, 12–26 weeks, Saturday and Sunday long runs).

### Task 3: Docs and full check

- [x] Spec 7.3 (long run, quality limits, suggestion, D11 wording) and `docs/research/daniels-rules.md`.
- [x] App tests whose sample plans change size. No screen changes are planned.
- [x] `npm test`, `npm run typecheck`, `npm run lint`, E2E, then the choice and session screens on the simulator at 50 and 96 km/week.

One PR into `develop`. No database change.
