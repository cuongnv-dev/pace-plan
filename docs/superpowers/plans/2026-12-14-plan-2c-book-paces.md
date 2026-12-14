# Plan 2c: Book paces Implementation Plan

**Status (2026-12-14):** written, waiting for the owner's review. Starts from `develop` after PR #27 (merged).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zone paces within 2 s/km of the book's Table 5.2 for VDOT 30–85, and accept race results down to VDOT 30.

**Architecture:** `pacesForVdot` keeps its signature and stays formula-based (no lookup table). E gets VDOT-dependent fractions, M gets a correction below VDOT 40, R becomes I minus a VDOT-dependent gap per 400 m. All constants live in `rules.ts` with `[DANIELS Table 5.2 fit]` labels. The test reference moves from vdoto2.com to a small sample of book rows.

**Tech Stack:** TypeScript, Vitest (`packages/core`), Jest + RNTL (`apps/mobile`).

**Spec:** `docs/superpowers/specs/2026-12-14-daniels-book-alignment-design.md` (sections 5.1, 6).

The design is built in this order (roadmap in `2026-12-11-pace-plan-roadmap-and-foundation.md`):

- **2c** (this plan): book paces, VDOT minimum 30.
- **2d**: shared rules + HM generator (ch.13).
- **2e**: FM plans (ch.14). Each plan's week pattern (P fraction, Q type per week) goes to the owner before its task is coded.
- **3a Tasks 3–6, rewritten**: runner profile (`profiles` table + RLS), plan suggestion, create-plan flow, Today and Plan screens.

The spec was updated to the design on 2026-12-14 (spec first); tasks below change code and tests to match it.

## Global Constraints

- `packages/core`: pure TS, no UI or Supabase import; tests first (CLAUDE.md).
- Every threshold lives in `packages/core/src/rules.ts` with its source label.
- No book table in code: paces come from formulas. Book numbers appear only as test fixtures (a sample of rows, each with its page).
- Max pace error against book fixtures: 2 s/km per zone (spec 4, 7.1).
- `pacesForVdot(vdot)` must stay valid, ordered and continuous for VDOT 28–85 (training blocks can sit up to 3 below VDOT 30, design 5.4).
- Never commit: each task ends with a proposed commit message and file list for the owner (memory rule). No Co-Authored-By trailer.
- Before saying a task is done: `npm test`, `npm run typecheck`, `npm run lint` from the repo root, all passing.

## Review Focus

1. Non-integer VDOT (e.g. 39.95 vs 40.05, 47.5): a piecewise fit must not jump. Expected: neighbouring VDOTs 0.1 apart differ by < 1.5 s/km in every zone. Test in Task 1.
2. VDOT 28–29.9 (training block below the input minimum): paces finite, positive, ordered. Test in Task 1 (range starts at 28).
3. VDOT exactly 30 and exactly 85: accepted by `validateResult` (both ends included). Test in Task 2.
4. A result just under 30 (e.g. 29.9): rejected with `vdotOutOfRange`, and the Pace screen still shows only the message. Test in Task 2.
5. Existing VDOT tests against vdoto2 (`vdoto2-fixtures.test.ts`) keep passing: only the pace reference moves to the book, not the VDOT formula.

---

### Task 1: Paces fitted to book Table 5.2

**Files:**
- Create: `packages/core/test/fixtures/daniels-table-5-2.json`
- Modify: `packages/core/test/paces.test.ts`
- Modify: `packages/core/src/rules.ts` (replace `ZONE_FRACTIONS.E` and `R_FASTER_THAN_I_S_PER_KM`; add the M correction)
- Modify: `packages/core/src/paces.ts`
- Modify: `docs/research/daniels-rules.md` (pace section: book page refs, ch.14 cross-check rules T = M − 15 s/1600 m, I = T − 6 s/400 m, R = I − 3 s/200 m noted as "not used, app always has a VDOT")

**Interfaces:**
- Consumes: `velocityAtVo2`, `raceTimeForVdot` from `vdot.ts` (unchanged).
- Produces: `pacesForVdot(vdot: number): ZonePaces` (same signature and type). `ZONE_FRACTIONS.T` (0.88) and `.I` (0.975) unchanged. Removed exports: `R_FASTER_THAN_I_S_PER_KM`, `ZONE_FRACTIONS.E` (grep the repo; nothing outside `paces.ts` uses them today).

- [ ] **Step 1: Write the fixture file**

Paces in s/km; `null` where the row is not sampled. Source: `docs/research/book-notes/photos` (p136–138). Before writing, re-read each value on the photo (page map in `book-notes/ch14-summary.md` header: Table 5.2 = photos 50, 49, 48, 47); fix any value that differs and note it in the task report.

```json
{
  "source": "Daniels' Running Formula 4th ed. (VN), Table 5.2 p136-138, sampled rows; s/km",
  "rows": [
    { "vdot": 30, "E": [447, 494], "M": 423, "T": 384, "I": 355, "R": 335 },
    { "vdot": 34, "E": null, "M": null, "T": null, "I": null, "R": 300 },
    { "vdot": 36, "E": [387, 431], "M": 361, "T": 333, "I": null, "R": null },
    { "vdot": 37, "E": [379, 422], "M": 353, "T": 326, "I": null, "R": null },
    { "vdot": 38, "E": null, "M": 345, "T": 319, "I": null, "R": null },
    { "vdot": 39, "E": null, "M": 337, "T": 312, "I": null, "R": null },
    { "vdot": 40, "E": [356, 398], "M": 329, "T": 306, "I": 282, "R": 260 },
    { "vdot": 45, "E": [323, 363], "M": null, "T": null, "I": null, "R": null },
    { "vdot": 46, "E": null, "M": null, "T": null, "I": null, "R": 230 },
    { "vdot": 50, "E": [296, 334], "M": 271, "T": 255, "I": 235, "R": 217.5 },
    { "vdot": 52, "E": null, "M": null, "T": null, "I": 228, "R": 212.5 },
    { "vdot": 55, "E": [274, 310], "M": null, "T": null, "I": null, "R": null },
    { "vdot": 60, "E": [255, 289], "M": 232, "T": 220, "I": 203, "R": 187.5 },
    { "vdot": 65, "E": [239, 271], "M": null, "T": null, "I": null, "R": null },
    { "vdot": 70, "E": [224, 255], "M": 204, "T": 194, "I": 179, "R": 162.5 },
    { "vdot": 73, "E": [217, 247], "M": 196, "T": 188, "I": null, "R": null },
    { "vdot": 85, "E": [191, 218], "M": null, "T": null, "I": 153, "R": 137.5 }
  ]
}
```

R values come from 400 m (×2.5) or 200 m (×5) times; I at VDOT 30 from the 400 m time (2:22 ×2.5).

- [ ] **Step 2: Rewrite `paces.test.ts` against the book**

Replace the vdoto2 pace tests (keep the third-party VDOT 49.8 check):

```ts
import book from './fixtures/daniels-table-5-2.json';

it.each(book.rows.map((r) => [r.vdot, r] as const))('matches book Table 5.2 within 2 s/km at VDOT %s', (vdot, row) => {
  const p = pacesForVdot(vdot);
  if (row.E) { expect(Math.abs(p.E.fast - row.E[0])).toBeLessThanOrEqual(2); expect(Math.abs(p.E.slow - row.E[1])).toBeLessThanOrEqual(2); }
  for (const z of ['M', 'T', 'I', 'R'] as const) if (row[z] !== null) expect(Math.abs(p[z] - row[z]!)).toBeLessThanOrEqual(2);
});
```

Change the ordering test's range to VDOT 28–85 (step 1). Add the continuity test:

```ts
it('has no jump: VDOT 0.1 apart differ by < 1.5 s/km in every zone, 28–85', () => {
  for (let v = 28; v < 85; v = Math.round((v + 0.1) * 10) / 10) {
    const a = pacesForVdot(v), b = pacesForVdot(v + 0.1);
    for (const [x, y] of [[a.E.fast, b.E.fast], [a.E.slow, b.E.slow], [a.M, b.M], [a.T, b.T], [a.I, b.I], [a.R, b.R]])
      expect(Math.abs(x - y)).toBeLessThan(1.5);
  }
});
```

Remove the `it.todo` about low VDOT and the `inRange` vdoto2 filter.

- [ ] **Step 3: Run the tests, watch them fail**

Run: `npm test -w packages/core -- paces`
Expected: FAIL on E rows (today's 0.70/0.62 is ~10 s/km slow at the fast end), M at 30–39, R at 34–46.

- [ ] **Step 4: Fit and implement**

In `rules.ts`, replace `ZONE_FRACTIONS.E` and `R_FASTER_THAN_I_S_PER_KM` with fitted constants, label `[DANIELS Table 5.2 fit, 2026-12-14]`, each with a one-line comment giving the max fixture error. Shapes are yours, within these limits:

- E: fraction of VDOT for each end, constant or linear in VDOT (start from 0.73 / 0.63; a constant pair is 2.6 / 3.4 s/km off at VDOT 30).
- M: predicted marathon pace plus a correction (s/km) that is 0 from VDOT 40 and grows linearly as VDOT drops below 40 (book M is 3–11 s/km slower at 30–39).
- R: `I − gap400 × 2.5`, with gap400 (s per 400 m) linear in VDOT between book points ~8 s near VDOT 40 and ~6 s near 60, clamped to [6, 8] outside (book p136 rule).

Use a scratch script to fit; do not commit it. Update the `pacesForVdot` doc comment (no more "decision D1").

- [ ] **Step 5: Run the tests**

Run: `npm test -w packages/core`
Expected: PASS (all core tests, including `vdoto2-fixtures.test.ts`).

- [ ] **Step 6: Update the research doc**

As in the Files list. Check spec 7.1 still matches what the tests check (it already names book Table 5.2).

- [ ] **Step 7: Checks and proposed commit**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all pass.

Propose to the owner: `feat(core): paces fitted to the book's Table 5.2 (E, M below 40, R gap)`, files: the ones above.

---

### Task 2: Accept results from VDOT 30

**Files:**
- Modify: `packages/core/src/rules.ts` (`VDOT_LIMITS.min` 39 → 30, comment: `[DANIELS Table 5.2 starts at 30; Table 5.3 has no E column below]`)
- Modify: `packages/core/test/rules.test.ts`, `packages/core/test/input.test.ts`
- Modify: `apps/mobile/src/screens/pace/__tests__/PaceScreen.test.tsx`, `apps/mobile/src/components/ResultForm/__tests__/resultForm.logic.test.ts` (their 5K 26:00 is now VDOT ~36, accepted)

**Interfaces:**
- Consumes: `VDOT_LIMITS`, `validateResult`, `vdotFromResult`.
- Produces: `VDOT_LIMITS = { min: 30, max: 85 }`.

- [ ] **Step 1: Write the failing tests**

`rules.test.ts`: `expect(VDOT_LIMITS).toEqual({ min: 30, max: 85 });`

`input.test.ts`: the test "keeps both VDOT limits inside the accepted range" already pins both ends through `VDOT_LIMITS`; keep it. In "rejects VDOT outside VDOT_LIMITS", the case `[5000, 1540]` (5K 25:40, VDOT ~37) is now accepted: replace it with `[5000, Math.ceil(raceTimeForVdot(5000, 29.9))]`. Fix the "VDOT ≥ 39" wording in the 21600 s test title to "≥ 30" and check the case still rejects.

Mobile tests: replace 5K `26:00` with a 5K time whose VDOT is under 30. Assert it in the test first: `expect(vdotFromResult(5000, toSeconds('35:00'))).toBeLessThan(30)` (or pick the time that makes it true), then keep the existing expectations (message only, no table, no 5K guide; `vdotOutOfRange`). Rename the PaceScreen test title to "(VDOT below 30)". Add one PaceScreen test: 5K `26:00` now shows the zone table.

- [ ] **Step 2: Run, watch them fail**

Run: `npm test`
Expected: FAIL on the `VDOT_LIMITS` value and on the new 26:00 table test.

- [ ] **Step 3: Change `VDOT_LIMITS.min` to 30**

Replace the whole comment block above `VDOT_LIMITS` (it describes the old block-until-book decision).

- [ ] **Step 4: Run the tests**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Checks**

Run: `npm test && npm run typecheck && npm run lint`. Expected: all pass.

Propose to the owner: `feat: accept race results from VDOT 30 (book Table 5.2)`, files: the ones above.

After this task the memory note "D1 pace method provisional" is closed (owner decision 2026-12-14); update it.
