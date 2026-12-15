# Plan 2e-d: FM Basic plan for new runners (Table 14.2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The book's 18-week Basic plan: sessions A–E by time with run/walk, 3–5 runs a week, two Q from week 9, race week by minutes.

**Architecture:** `fm/basic.ts` with its own table (`basicTable.ts`). Sessions are minutes, so steps carry `durationS` (and a `distanceM` at E slow pace for the week total, as HM E-by-minutes does). A new step zone `W` (walk). Time-based, so zone caps do not apply (D19); `validatePlan` skips them for Basic.

**Tech Stack:** TypeScript strict, Vitest; mobile mapping only for the new zone if the UI lists zones.

**Spec:** `docs/spec.md` 7.3 (Session model: zone `W` for Basic); overview: `docs/superpowers/plans/2026-12-14-plan-2e-fm-book.md` (Basic week shape, D8, D19); book data: `docs/research/book-notes/ch14-summary.md` section 2.1.

**Depends on:** 2e-a (calendar, race-week builder, fitting).

## Global Constraints

Same as 2e-a. No DB change: `steps` is jsonb, the new zone needs no column (the `planned_sessions.kind` check is unchanged).

## Decisions this plan applies

| Topic | Rule |
| --- | --- |
| Runs | 3 → A, C, E; 4 → A, C, E + B; 5 or 6 → A–E (6 runs: the 6th day is a 30 min E run, CHOSEN; the book stops at 5). [DANIELS p316] |
| Days, weeks 18–10 | From the long-run day `d` (the book week's first day is `d`): A `d+1`, B `d+2`, C `d+3`, D `d+5`, E `d+6` (CHOSEN; E is the week's last session as the book says, and A, C, E keep a day between them). 3 runs use A, C, E; 4 runs add B. |
| Days, weeks 9–2 | Q1 on the long-run day, Q2 on `d + 3` (≥ 2 E days between, book p316); other runs E 30 min. |
| "Repeat A" | B and D copy that week's A (book "if you run today, repeat A"); wk 13–12 B / D = 3 × 10:00 E w/ 5:00 W; wk 11–10 D = 3 × 10:00 E w/ 5:00 W. |
| Ranges | Upper value: "15:00–20:00 E" → 20, "25:00–30:00" → 30, "30:00–45:00" → 45. |
| Strides | "5 ST" / "10 ST" → strides with `repeat` 5 / 10, 20 s, 1 min walk (book p316: 15–20 s, 1 min rest). |
| Week km | Sum of the sessions (E and W minutes at E slow / walk pace). No staircase: the book sets no volume. `Plan.peakKm` = the largest week. |
| Walk pace | `W` steps carry `durationS` only; `distanceM` = minutes × 100 m (6 km/h, CHOSEN, `BASIC.walkKmh`). |
| More than 18 weeks | Repeat weeks 18–16 before the start (D8: Basic repeats, no base weeks). Fewer: last N weeks (D7). |
| VDOT | VDOT_now throughout (the book gives no offset for Basic). |
| Week 10 race slot | C of week 10 (continuous run covering 10K) is `raceSlot: true` (book p316). |
| Caps | None (D19); a T block over 20 min (wk 11 20:00 T) stays continuous: it is at the 20-min limit. |

## Review Focus

1. **3 runs:** only A, C, E, with a day between each, and weeks 9–2 still two Q. Test in Task 2.
2. **24 weeks:** weeks 18–16 repeated twice before week 18. Test in Task 2.
3. **Very slow runner (VDOT 30):** the 150 min L stays 150 min; plan valid (no M or long-run cap errors). Test in Task 2.
4. **Stored and read back:** a `W` step survives `toPlanRows` → `fromPlanRows`. Test in Task 3.
5. **Mobile pace display:** a `W` step has no pace; the plan screen code that maps zones to paces does not crash. Test in Task 3.

---

### Task 1: Zone `W` and the Basic table

**Files:**
- Modify: `packages/core/src/plan/types.ts` (`StepZone` + `'W'`), any `Record<StepZone, …>` the type check flags (paces, labels)
- Create: `packages/core/src/plan/fm/basicTable.ts`
- Modify: `src/rules.ts` (`BASIC`)
- Test: `packages/core/test/plan/fm/basicTable.test.ts`

**Interfaces:**
- Produces:

```ts
/** Minutes-based piece; `W` is walking. */
export type BPiece = { z: 'E' | 'T' | 'M' | 'W'; min: number } | { x: number; run: { z: 'E' | 'T'; min: number }; walkMin: number } | { st: number };
export type BCell = { pieces: BPiece[]; long?: true; raceSlot?: true };
export type BasicWeek = { A: BCell; B: BCell; C: BCell; D: BCell; E: BCell } | { q1: BCell; q2: BCell };
export const BASIC_TABLE: Readonly<Record<number, BasicWeek>>; // keys 2…18
export const BASIC_RACE: RaceWeek2Q;                             // 90, 60, Q2, 45, 30, 30(day 2, may rest), 30
```

- `BASIC = { nativeWeeks: 18, walkKmh: 6, strideS: 20, strideWalkS: 60, sixthRunMin: 30, qFromWeek: 9 }` [DANIELS p316–319; walkKmh, sixthRunMin CHOSEN].

- [ ] **Step 1: Failing tests**

```ts
it('has A–E for weeks 18–10 and Q1/Q2 for 9–2', () => {
  for (const w of range(10, 18)) expect(Object.keys(BASIC_TABLE[w]!).sort()).toEqual(['A', 'B', 'C', 'D', 'E']);
  for (const w of range(2, 9)) expect(Object.keys(BASIC_TABLE[w]!).sort()).toEqual(['q1', 'q2']);
});
it('reads wk 18 A as 15 × 1:00 E with 1:00 walk, B and D as A', () => {
  const w = BASIC_TABLE[18] as { A: BCell; B: BCell; D: BCell };
  expect(w.A.pieces).toEqual([{ x: 15, run: { z: 'E', min: 1 }, walkMin: 1 }]);
  expect([w.B, w.D]).toEqual([w.A, w.A]);
});
it('reads the 9–2 long runs as minutes (wk 4 L 150, wk 7 M 105, wk 3 M 135)', () => {
  expect([BASIC_TABLE[4], BASIC_TABLE[7], BASIC_TABLE[3]].map((w) => (w as { q1: BCell }).q1.pieces))
    .toEqual([[{ z: 'E', min: 150 }], [{ z: 'M', min: 105 }], [{ z: 'M', min: 135 }]]);
});
it('takes the upper value of ranges (wk 14 E: 3 × 4:00 E w/ 4:00 W + 20 min E + 6 min W)', () => {
  expect((BASIC_TABLE[14] as { E: BCell }).E.pieces).toEqual([{ x: 3, run: { z: 'E', min: 4 }, walkMin: 4 }, { z: 'E', min: 20 }, { z: 'W', min: 6 }]);
});
```

- [ ] **Step 2: Run `npm test -w packages/core -- fm/basicTable` — Expected: FAIL.**
- [ ] **Step 3: Add `'W'`; transcribe Table 14.2; add `BASIC`. Run `npm run typecheck` and fix every place the new zone reaches (core paces: `W` has no pace; mobile zone labels: add `W`).**
- [ ] **Step 4: Run — Expected: PASS; typecheck 0 errors.**
- [ ] **Step 5: Suggested commit:** `feat(core): walk zone and Daniels Basic marathon table (Table 14.2)`

---

### Task 2: Basic generator

**Files:**
- Create: `packages/core/src/plan/fm/basic.ts`
- Modify: `fm/generate.ts` (route `'basic'`), `plan/types.ts` (`FmPlanId` + `'basic'`), `plan/validate.ts` (Basic: skip zone-share caps and the long-run cap, D19)
- Test: `packages/core/test/plan/fm/basic.test.ts`

**Interfaces:**
- Produces: `generateBasic(input: PlanInput): Plan`.

- [ ] **Step 1: Failing tests**

```ts
const basic = { ...base, fmPlan: 'basic' as const, runsPerWeek: 4 as const, currentKmPerWeek: 20, longestRunKm: 8, vdot: 32 };
it('lays out A, C, E + B with 4 runs, valid', () => {
  const plan = generatePlan(basic);
  expect(validatePlan(plan, basic)).toEqual([]);
  expect(plan.weeks[0]!.sessions.map((s) => daysBetween(plan.weeks[0]!.start, s.date))).toEqual([1, 2, 3, 6]); // A B C E
});
it('has two Q from week 9 with at least 2 E days between', () => {
  const w9 = generatePlan(basic).weeks[9]!;
  const q = w9.sessions.filter((s) => s.kind !== 'easy').map((s) => s.date);
  expect(q).toHaveLength(2);
  expect(daysBetween(q[0]!, q[1]!)).toBe(3);
});
it('stores run/walk as E and W steps by time', () => {
  expect(generatePlan(basic).weeks[0]!.sessions[0]!.steps).toEqual([{ zone: 'E', durationS: 60, distanceM: expect.any(Number), repeat: 15, recoveryS: 60 }]);
});
// Review Focus 1–3
it('uses A, C, E with a day between each at 3 runs', () => {
  const plan = generatePlan({ ...basic, runsPerWeek: 3 as const });
  expect(plan.weeks[0]!.sessions.map((s) => daysBetween(plan.weeks[0]!.start, s.date))).toEqual([1, 3, 6]);
});
it('repeats weeks 18–16 before a 24-week plan', () => {
  const plan = generatePlan({ ...basic, today: '2026-11-15' }); // 24 weeks
  const firstSteps = (i: number) => plan.weeks[i]!.sessions[0]!.steps;
  expect([firstSteps(0), firstSteps(1), firstSteps(2)]).toEqual([firstSteps(3), firstSteps(4), firstSteps(5)]);
});
it('keeps the 150 min L at VDOT 30 and stays valid', () => {
  const i = { ...basic, vdot: 30 }; const plan = generatePlan(i);
  expect(validatePlan(plan, i)).toEqual([]);
  expect(plan.weeks.at(-4)!.sessions.find((s) => s.kind === 'long')!.steps[0]).toMatchObject({ zone: 'E', durationS: 9000 }); // book wk 4
});
```

(Step shape for run/walk: one step `{ zone: 'E', durationS, repeat, recoveryS }` with the walk as `recoveryS`; a walk block standing alone is a `W` step.)

- [ ] **Step 2: Run — Expected: FAIL.**
- [ ] **Step 3: Implement `generateBasic` and the `validatePlan` exemption.**
- [ ] **Step 4: Run `npm test -w packages/core` — Expected: PASS.**
- [ ] **Step 5: Suggested commit:** `feat(core): Daniels Basic marathon plan by time, 3–5 runs`

---

### Task 3: Mobile: walk zone through storage and the plan screen

**Files:**
- Modify: `apps/mobile/src/data/__tests__/planRows.logic.test.ts`; any zone label / pace map in `apps/mobile/src` that typecheck flags
- Test: as above, plus the plan screen test that renders sessions (if it maps zones to paces)

- [ ] **Step 1: Failing test:** a Basic plan through `toPlanRows` → `fromPlanRows` keeps `W` steps (deep equal on the steps of week 1).
- [ ] **Step 2: Run `npm test -w apps/mobile` — Expected: FAIL only if a mapping drops unknown zones; otherwise the test passes at once and is kept as a guard (note it in the task report).**
- [ ] **Step 3: Fix what fails; add `W` to the zone labels (i18n "Walk" / "Đi bộ").**
- [ ] **Step 4: Run `npm test`, `npm run typecheck`, `npm run lint` — Expected: green.**
- [ ] **Step 5: Docs: spec 7.3 status line; `daniels-rules.md` bullet. Suggested commit:** `feat(mobile): show and store walk steps of the Basic plan`

## Done when

`fmPlan: 'basic'` gives valid plans for runs 3–6 × weeks 12, 18, 24 × VDOT 30, 40; a sample is shown to the owner next to Table 14.2 before the PR.
