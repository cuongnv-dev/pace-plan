# Plan 2e-e: FM plan suggestion and runner-profile fields Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From the runner profile, core says which FM programs are offered, which is the default, and why; hidden programs are not offered. No UI here (Plan 3a builds the screen).

**Architecture:** `PlanInput` gains the profile fields of spec step 4 (minus free time, owner 2026-12-14). `fm/suggest.ts` exports one pure function. Reasons are codes; the mobile app turns them into sentences (our own words, i18n) in Plan 3a.

**Tech Stack:** TypeScript strict, Vitest.

**Spec:** `docs/spec.md` section 4 step 4 (runner profile) and 7.3 "Plan suggestion (FM)"; overview D9.

**Depends on:** 2e-a … 2e-d (every program must exist to be suggested).

## Owner rulings (2026-12-14, Q-e1)

- **No free-time field.** The app does not ask for free time per day: drop it from spec step 4, drop "≥ 2 h free a day" from the Final 18 condition and the "weekday session exceeds the free time" hiding rule from spec 7.3.
- **Longest run: km or minutes.** The runner enters the longest run of the last 6 weeks in km **or** in minutes (one of the two). Core keeps both fields and fills the missing one at E slow pace of `input.vdot` (`kmForMinutes`, and its inverse `minutesForKm`), so the generator always has km and the suggestion always has minutes. Bounds: km 5–50 as today; minutes 20–300 (CHOSEN, the km bounds at E pace span about this). The UI shows minutes over 60 as hours and minutes (150 → 2 h 30 min); that is Plan 3a.
- Other fields: fast workouts yes/no; consistent running `<4 | 4-5 | 6+` weeks. Missing fields (HM, old plans) count as the least fit answer.

## Global Constraints

Same as 2e-a. Stored plans keep their `input` jsonb as is: new optional fields need no migration. Thresholds live in `rules.ts` as `FM_SUGGEST` [CHOSEN; book p319, p357–358 where noted].

## Rules (spec 7.3, verbatim values)

| Program | Offered when |
| --- | --- |
| Basic | always |
| 2Q | runs ≥ 5 and consistent ≥ 6 weeks |
| 4-week cycle | runs ≥ 5 and consistent ≥ 4 weeks (`4-5` or `6+`) |
| 5-week cycle | runs ≥ 5 |
| Final 18 (km and time) | km/week ≥ 125, longest run ≥ 120 min [DANIELS p357–358, p364] |
| Final 12 | 12–17 weeks to race, consistent ≥ 4 weeks, runs ≥ 5 (D9) |

Hidden (not offered) even if the row matches: its fit is impossible (`generatePlan` throws or `validatePlan` returns violations).

Default, first match: no fast workouts or km/week < 40 → Basic; Final 18 offered → Final 18 (km); 19–26 weeks and 4-week offered → 4-week; 12–18 weeks, consistent ≥ 6 and 2Q offered → 2Q; otherwise Basic.

## Review Focus

1. **HM input:** `suggestFmPlan` is FM-only; called with `goal: 'HM'` it throws (programming error), and `validatePlanInput` does not require the new fields for HM. Test in Task 1.
2. **Missing fields (old plan re-opened):** suggestion still works, defaulting to Basic. Test in Task 2.
3. **Longest run given only in km (or only in minutes):** the other is filled at E slow pace; a 32 km runner at VDOT 50 reaches the 120 min Final 18 condition. Test in Task 1.
4. **Default not offered** (19–26 weeks but runs 4 → 4-week hidden): default falls to Basic, never to a hidden plan. Test in Task 2.
5. **Final 18 time variant:** offered exactly when Final 18 km is, never the default. Test in Task 2.

---

### Task 1: Profile fields in `PlanInput`

**Files:**
- Modify: `packages/core/src/plan/types.ts`, `packages/core/src/plan/input.ts`, `src/rules.ts` (`PLAN_INPUT_LIMITS` gains the bounds of Q-e1)
- Test: `packages/core/test/plan/input.test.ts`

**Interfaces:**
- Produces: `PlanInput.longestRunMin?: number`, `fastWorkouts6w?: boolean`, `consistentWeeks?: '<4' | '4-5' | '6+'`; `PlanInputError` gains `'longestRunMin'`; `completeLongestRun(input: PlanInput): PlanInput` fills `longestRunKm` from `longestRunMin` or the reverse (E slow pace, km floored to 0.5, minutes rounded); `minutesForKm(km, paceSPerKm)` in `limits.ts`.
- `longestRunKm` stays required in `PlanInput`: the create-plan hook calls `completeLongestRun` on a draft that has one of the two before `generatePlan`. The draft type is `Omit<PlanInput, 'longestRunKm'> & { longestRunKm?: number }`.

- [ ] **Step 1: Failing tests**

```ts
it('accepts the profile fields within bounds and rejects them outside', () => {
  expect(validatePlanInput({ ...fm, longestRunMin: 120, fastWorkouts6w: true, consistentWeeks: '6+' })).toEqual([]);
  expect(validatePlanInput({ ...fm, longestRunMin: 10 })).toContain('longestRunMin');
});
it('fills the longest run in km from minutes and the reverse, at E slow pace', () => {
  const slow = pacesForVdot(50).E.slow; // s/km
  expect(completeLongestRun({ ...fmDraft, longestRunMin: 150 }).longestRunKm).toBe(floorTo((150 * 60) / slow, 0.5));
  expect(completeLongestRun({ ...fmDraft, longestRunKm: 32 }).longestRunMin).toBe(Math.round((32 * slow) / 60));
});
it('reaches the Final 18 long-run condition from km alone (32 km at VDOT 50 ≥ 120 min)', () => {
  expect(completeLongestRun({ ...fmDraft, longestRunKm: 32 }).longestRunMin).toBeGreaterThanOrEqual(120);
});
it('does not need the fields (HM, old plans)', () => {
  expect(validatePlanInput(hm)).toEqual([]);
});
```

- [ ] **Step 2: Run `npm test -w packages/core -- input` — Expected: FAIL.**
- [ ] **Step 3: Add the fields, the checks, `minutesForKm` and `completeLongestRun`.**
- [ ] **Step 4: Run — Expected: PASS; `npm run typecheck` 0 errors (mobile builds `PlanInput` objects; optional fields break nothing).**
- [ ] **Step 5: Suggested commit:** `feat(core): runner-profile fields in the plan input`

---

### Task 2: `suggestFmPlan`

**Files:**
- Create: `packages/core/src/plan/fm/suggest.ts`
- Modify: `src/rules.ts` (`FM_SUGGEST`), `packages/core/src/plan/index.ts` (export)
- Test: `packages/core/test/plan/fm/suggest.test.ts`

**Interfaces:**
- Produces:

```ts
export type SuggestReason =
  | 'newRunner' | 'lowVolume' | 'highVolume' | 'longRunTwoHours' | 'longWindow' | 'shortWindow'
  | 'consistent' | 'fiveRuns' | 'fallback';
export type FmSuggestion = {
  default: FmPlanId;
  offered: { id: FmPlanId; reasons: SuggestReason[] }[]; // Basic first, then book order: 2Q, cycle4, cycle5, final18, final18Time, final12
  hidden: { id: FmPlanId; why: 'conditions' | 'cannotFit' }[];
};
export const suggestFmPlan = (input: PlanInput): FmSuggestion;
```

- `FM_SUGGEST = { minRuns: 5, consistent2Q: '6+', consistentOther: '4-5', final18: { km: 125, longMin: 120 }, final12Weeks: [12, 17], basicBelowKm: 40, cycle4Weeks: [19, 26], twoQWeeks: [12, 18] }`.
- Reasons per offered plan (codes only): Basic → `newRunner` (no fast workouts) or `lowVolume` (< 40 km) or `fallback`; 2Q → `fiveRuns`, `consistent`, `shortWindow`; cycle4 → `fiveRuns`, `longWindow`; cycle5 → `fiveRuns`; Final 18 → `highVolume`, `longRunTwoHours`; Final 12 → `shortWindow`, `consistent`. The default's reasons come first in its entry.

- [ ] **Step 1: Failing tests**

```ts
const fit = { ...base, runsPerWeek: 6 as const, currentKmPerWeek: 80, longestRunMin: 150, fastWorkouts6w: true, consistentWeeks: '6+' as const };
it('suggests 2Q for a consistent 6-run runner, 18 weeks, offering Basic, 2Q, 4-week, 5-week', () => {
  const s = suggestFmPlan(fit);
  expect(s.default).toBe('2Q');
  expect(s.offered.map((o) => o.id)).toEqual(['basic', '2Q', 'cycle4', 'cycle5']);
  expect(s.hidden.map((h) => h.id)).toEqual(['final18', 'final18Time', 'final12']);
});
it('suggests Basic with no fast workouts or under 40 km', () => {
  expect(suggestFmPlan({ ...fit, fastWorkouts6w: false }).default).toBe('basic');
  expect(suggestFmPlan({ ...fit, currentKmPerWeek: 35, longestRunKm: 15 }).default).toBe('basic');
});
it('suggests Final 18 at 130 km and a 2 h 30 min long run; the time variant offered, not default', () => {
  const s = suggestFmPlan({ ...fit, currentKmPerWeek: 130, longestRunKm: 32 });
  expect(s.default).toBe('final18');
  expect(s.offered.map((o) => o.id)).toContain('final18Time');
});
it('suggests the 4-week cycle for 22 weeks', () => {
  expect(suggestFmPlan({ ...fit, today: '2026-11-29' }).default).toBe('cycle4');
});
it('offers Final 12 only with 12–17 weeks', () => {
  expect(suggestFmPlan({ ...fit, today: '2027-01-31' }).offered.map((o) => o.id)).toContain('final12'); // 13 weeks
});
// Review Focus
it('throws for an HM input', () => { expect(() => suggestFmPlan({ ...fit, goal: 'HM' })).toThrow(); });
it('defaults to Basic when the profile fields are missing', () => {
  const { longestRunMin, fastWorkouts6w, consistentWeeks, ...old } = fit;
  expect(suggestFmPlan(old).default).toBe('basic');
});
it('hides Final 18 below 120 min long run even at 130 km', () => {
  expect(suggestFmPlan({ ...fit, currentKmPerWeek: 130, longestRunKm: 20, longestRunMin: 110 }).hidden).toContainEqual({ id: 'final18', why: 'conditions' });
});
it('never defaults to a hidden plan (22 weeks, 4 runs → Basic)', () => {
  expect(suggestFmPlan({ ...fit, today: '2026-11-29', runsPerWeek: 4 }).default).toBe('basic');
});
```

- [ ] **Step 2: Run `npm test -w packages/core -- fm/suggest` — Expected: FAIL.**
- [ ] **Step 3: Implement `suggestFmPlan`: `completeLongestRun` → conditions → generate each candidate (try/catch + `validatePlan`) → default rules.**
- [ ] **Step 4: Run `npm test`, `npm run typecheck`, `npm run lint` — Expected: green.**
- [ ] **Step 5: Docs: spec step 4 (no free time; longest run in km or minutes, minutes over 60 shown as h:mm) and 7.3 (Final 18 condition without free time; no free-time hiding rule; status line "FM suggestion in core since 2e-e; screen in Plan 3a"). Suggested commit:** `feat(core): suggest an FM program from the runner profile`

## Done when

`suggestFmPlan` covers the spec table; the owner sees a short matrix (6 sample runners → default + offered) before the PR. Plan 3a Tasks 3–6 can start.
