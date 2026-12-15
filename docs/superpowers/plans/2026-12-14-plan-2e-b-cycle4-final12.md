# Plan 2e-b: FM 4-week cycle (Table 14.4) and Final 12 weeks (Table 14.9) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two more FM programs built on the 2Q engine of 2e-a: the 4-week cycle (26 weeks, every 4th week E only) and the Final 12 weeks (two Q, no bands).

**Architecture:** Both are `TwoQProgram` data for `generateTwoQ` (2e-a). The engine gains three things: no-Q weeks, km-based pieces (Final 12 prints km in its long and progression runs), and a single-band program.

**Tech Stack:** TypeScript strict, Vitest.

**Spec:** `docs/spec.md` 7.3; overview and decisions D1–D19: `docs/superpowers/plans/2026-12-14-plan-2e-fm-book.md`; book data: `docs/research/book-notes/ch14-summary.md` sections 2.3 (Table 14.4) and 2.7 (Table 14.9).

**Depends on:** 2e-a merged.

## Global Constraints

Same as 2e-a: thresholds in `rules.ts` with labels; cells as numbers with page labels (D11); no schema change; `npm test`, `npm run typecheck`, `npm run lint` green; no agent commit, suggested messages only.

## Decisions this plan applies

| Topic | Rule |
| --- | --- |
| 4-week length | Native 26 weeks; fewer → last N (D7, the cycle phase stays fixed by weeks to race); more is impossible (26 is the app's max). |
| NoQ weeks | Weeks 26, 22, 18, 14, 10, 6, 2: E only, strides on 2 days, km = `min(p × P, level)` (book "all-week E + 6–8 ST on 2 days"). `maxQualityPerWeek` sees them as `recovery: true`. |
| 4-week VDOT | Weeks 26–19: VDOT − 3; 18–11: − 2; 10–1: − 1 (design 5.8: never VDOT_now). [DANIELS p336] |
| "L < X km & Y min" | Long run = min(X km, Y min at E slow, week long-run cap). |
| H | "n × 3 min H (I pace)" → I reps by minutes (2e-a `{ z: 'I', min }`). |
| T + R cells | A cell with T and R → ½ each (spec combos); T + H + R → ⅓ each. |
| 4-week race week | Bands 2–7: 90, 60, Q2 = 3 × 1T (2 min rest), 60, 45, 30, 30 min. Band 1: same without day 3 (book lists none). |
| D14 / D15 | Band 1 wk 15 and 11 split as approved; "20 jg" → 200 m jog; "200 E" → 200 m jog; "34 m" → 34 km; "2T + 2" → 2T + 2E. |
| Final 12 | Native 12 weeks, one table, P fractions: 12 → 0.9 (D17), 11 → 0.9, 10 → 0.8, 9 → 1.0, 8 → 0.9, 7 → 0.7, 6 → 1.0, 5 → 0.8, 4 → 0.7, 3 → 0.7, 2 → 0.7 (D17). VDOT_now. More than 12 weeks → base weeks (D8). |
| Final 12 cells | "continuous E 32 km" → `{ z: 'L', km: 32 }`; "19 km gradually to T for the last 5 km + 2E" → `{ z: 'E', km: 14 }, { z: 'T', km: 5 }, { z: 'E', mi: 2 }` (the T block follows D13); wk 9 Q2 built from its printed pieces (D16); "OR" → first option. |
| Final 12 race week | 90, 60, Q2 = 2E + 4 × 1,200 m T (2 min E) + 2E, 50, 40, 20, 30 min. |

## Review Focus

1. **4-week plan cut to 13 weeks** (VDOT − 2 then − 1, NoQ weeks 10, 6, 2 kept in place). Test in Task 2.
2. **NoQ week next to a Q week across the boundary** (week 10 NoQ, week 9 L on Sunday): no hard days in a row. Test in Task 2.
3. **Low P on Final 12 (40 km):** the 32–35 km long runs are cut to the long-run cap; plan valid. Test in Task 3.
4. **Final 12 at 18 weeks:** 6 base weeks then book week 12. Test in Task 3.
5. **Band 1 race week without day 3:** 5 runs fit, no crash on the missing day. Test in Task 2.

---

### Task 1: Engine additions

**Files:**
- Modify: `packages/core/src/plan/fm/tables.ts`, `fm/sessions.ts`, `fm/generate.ts`, `plan/types.ts`
- Test: `packages/core/test/plan/fm/sessions.test.ts`, `fm/generate.test.ts`

**Interfaces:**
- Consumes: 2e-a `Piece`, `Band2Q`, `TwoQProgram`, `generateTwoQ`.
- Produces:
  - `Piece` gains `{ z: 'E' | 'M' | 'T'; km: number }`; `Rep` gains `{ z: 'T'; km: number }`.
  - `type BookWeek = { p: number; q1: Cell; q2: Cell } | { p: number; noQ: true }`; `Band2Q.weeks: Record<number, BookWeek>`; `RaceWeek2Q.minutes` keys optional (band 1 has no day 3).
  - `FmPlanId = '2Q' | 'cycle4' | 'final12'`.

- [ ] **Step 1: Failing tests:** `fmSession` of `{ pieces: [{ z: 'E', km: 14 }, { z: 'T', km: 5 }, { z: 'E', mi: 2 }] }` at VDOT 50, 100 km → steps `E 14000`, T split per D13 (5 km ≈ 21 min → 2 reps, 2 min rest), `E 3200`. `generateTwoQ` with a one-band program whose week 4 is `{ p: 1, noQ: true }` → that week has only E sessions, strides on 2, `recovery: true`.
- [ ] **Step 2: Run `npm test -w packages/core -- fm/` — Expected: FAIL.**
- [ ] **Step 3: Implement the union types, km pieces, NoQ weeks, optional race-week days.**
- [ ] **Step 4: Run — Expected: PASS; all 2e-a tests still PASS.**
- [ ] **Step 5: Suggested commit:** `feat(core): FM engine handles no-Q weeks and km pieces`

---

### Task 2: 4-week cycle

**Files:**
- Modify: `packages/core/src/plan/fm/tables.ts` (`TABLE_4W`), `fm/generate.ts` (program `CYCLE4`), `src/rules.ts` (`FM_CYCLE4`)
- Test: `packages/core/test/plan/fm/tables.test.ts`, `fm/generate.test.ts`

**Interfaces:**
- Produces: `TABLE_4W: readonly Band2Q[]` (7 bands, weeks 26…2); `FM_CYCLE4 = { nativeWeeks: 26, vdotOffset: [[19, -3], [11, -2], [1, -1]], noQWeeks: [26, 22, 18, 14, 10, 6, 2] }` [DANIELS p334–337].

- [ ] **Step 1: Failing tests**

```ts
it('has NoQ exactly on weeks 26, 22, 18, 14, 10, 6, 2 in every band', () => {
  for (const b of TABLE_4W) expect(range(2, 26).filter((w) => 'noQ' in b.weeks[w]!)).toEqual([2, 6, 10, 14, 18, 22, 26]);
});
it('matches the printed totals wherever a cell is all distance', () => { /* the TABLE_2Q check from 2e-a Task 2, run over TABLE_4W */ });
it('keeps the band 6 P fractions (wk 26…2)', () => {
  expect(range(2, 26).reverse().map((w) => TABLE_4W[5]!.weeks[w]!.p)).toEqual(
    [.8, .9, .8, .9, 1, .8, 1, .9, .9, .8, .9, .8, 1, .9, .8, .7, .6, .9, 1, .8, .9, .9, .9, .8, .7]);
});
it('reads band 1 wk 15 and 11 as approved (D14)', () => {
  expect(TABLE_4W[0]!.weeks[15]).toMatchObject({ q2: { pieces: [{ z: 'E', mi: 2 }, { x: 4, rep: { z: 'T', mi: 1 }, rec: { restMin: 1 } }, { x: 8, rep: { z: 'R', m: 200 }, rec: { jogM: 200 } }, { z: 'E', mi: 2 }] } });
});
it('builds a 26-week cycle4 plan: VDOT − 3 / − 2 / − 1, E-only weeks on 26, 22, …, valid', () => {
  const input = { ...base, fmPlan: 'cycle4' as const, today: '2026-11-01' };
  const plan = generatePlan(input);
  expect(validatePlan(plan, input)).toEqual([]);
  expect(plan.weeks.map((w) => w.vdot)).toEqual([...Array(8).fill(47), ...Array(8).fill(48), ...Array(10).fill(49)]);
  expect(plan.weeks.filter((w) => w.recovery).map((w) => 27 - w.index)).toEqual([26, 22, 18, 14, 10, 6, 2]);
});
// Review Focus 1, 2, 5
it('cuts to the last 13 weeks with VDOT − 2 then − 1', () => {
  expect(generatePlan({ ...base, fmPlan: 'cycle4', today: '2027-01-31' }).weeks.map((w) => w.vdot)).toEqual([48, 48, 48, ...Array(10).fill(49)]);
});
it('never puts two hard days in a row across a NoQ week', () => {
  for (const runsPerWeek of [5, 6] as const) for (const km of [50, 90, 130]) for (const raceDate of ['2027-05-02', '2027-04-28']) {
    const i = { ...base, fmPlan: 'cycle4' as const, today: '2026-11-01', runsPerWeek, currentKmPerWeek: km, longestRunKm: Math.min(km, 30), raceDate };
    expect(validatePlan(generatePlan(i), i)).toEqual([]);
  }
});
it('fits band 1 race week (no day 3) with 5 runs', () => {
  const i = { ...base, fmPlan: 'cycle4' as const, today: '2026-11-01', runsPerWeek: 5 as const, currentKmPerWeek: 50, longestRunKm: 20 };
  expect(generatePlan(i).weeks.at(-1)!.sessions.map((s) => daysBetween(s.date, i.raceDate))).toEqual([7, 6, 5, 4, 1, 0]);
});
```

(Band 6 fractions checked against the notes, wk 26 → 2.)

- [ ] **Step 2: Run — Expected: FAIL.**
- [ ] **Step 3: Transcribe Table 14.4 (7 bands) from the notes; add `FM_CYCLE4` and the `CYCLE4` program; route `fmPlan: 'cycle4'`.**
- [ ] **Step 4: Run `npm test -w packages/core` — Expected: PASS.**
- [ ] **Step 5: Suggested commit:** `feat(core): Daniels 4-week cycle marathon plan (Table 14.4)`

---

### Task 3: Final 12 weeks

**Files:**
- Modify: `fm/tables.ts` (`TABLE_F12`, one band with `maxKm: Infinity`), `fm/generate.ts` (program `FINAL12`), `rules.ts` (`FM_FINAL12`)
- Test: `fm/tables.test.ts`, `fm/generate.test.ts`

**Interfaces:**
- Produces: `TABLE_F12: readonly [Band2Q]`; `FM_FINAL12 = { nativeWeeks: 12, vdotOffset: [[1, 0]] }` [DANIELS p371–374; wk 12 and wk 2 P CHOSEN, D17].

- [ ] **Step 1: Failing tests**

```ts
it('has the approved P fractions', () => {
  expect(range(2, 12).reverse().map((w) => TABLE_F12[0].weeks[w]!.p)).toEqual([.9, .9, .8, 1, .9, .7, 1, .8, .7, .7, .7]);
});
it('builds wk 9 Q2 from its printed pieces (D16)', () => {
  expect(TABLE_F12[0].weeks[9]!).toMatchObject({ q2: { pieces: [{ z: 'E', mi: 2 }, { z: 'T', mi: 5 }, { z: 'E', min: 5 }, { z: 'T', mi: 4 }, { z: 'E', min: 4 },
    { z: 'T', mi: 3 }, { z: 'E', min: 3 }, { z: 'T', mi: 1 }, { z: 'E', mi: 2 }] } });
});
it('builds a 12-week final12 plan at VDOT now, valid', () => {
  const input = { ...base, fmPlan: 'final12' as const, today: '2027-02-07' };
  const plan = generatePlan(input);
  expect(validatePlan(plan, input)).toEqual([]);
  expect(new Set(plan.weeks.map((w) => w.vdot))).toEqual(new Set([50]));
});
// Review Focus 3, 4
it('caps the 32–35 km long runs at 40 km/week', () => {
  const i = { ...base, fmPlan: 'final12' as const, today: '2027-02-07', currentKmPerWeek: 40, longestRunKm: 15 };
  const plan = generatePlan(i);
  expect(validatePlan(plan, i)).toEqual([]);
  expect(plan.maxLongRunKm).toBeLessThan(32);
});
it('puts 6 base weeks before book week 12 for an 18-week race', () => {
  const plan = generatePlan({ ...base, fmPlan: 'final12' });
  expect(plan.weeks.slice(0, 6).every((w) => w.sessions.every((s) => s.kind === 'easy'))).toBe(true);
  expect(plan.weeks[6]!.sessions.filter((s) => s.kind !== 'easy')).toHaveLength(2);
});
```


- [ ] **Step 2: Run — Expected: FAIL.**
- [ ] **Step 3: Transcribe Table 14.9; add `FM_FINAL12`, program `FINAL12`, route `'final12'`.**
- [ ] **Step 4: Run `npm test`, `npm run typecheck`, `npm run lint` — Expected: green.**
- [ ] **Step 5: Docs:** spec 7.3 status line (4-week, Final 12 done), `daniels-rules.md` bullet. **Suggested commit:** `feat(core): Daniels Final 12 weeks marathon plan (Table 14.9)`

## Done when

`fmPlan: 'cycle4'` and `'final12'` give valid plans across runs 5–6 × km 40–150 × their week ranges; a sample of each is shown to the owner next to the book table before the PR.
