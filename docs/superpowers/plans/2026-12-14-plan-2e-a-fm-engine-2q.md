# Plan 2e-a: FM engine + 2Q plan (Daniels Table 14.3) Implementation Plan

**Replaced later (spec 7.3 is right):** the rows Caps and Continuous T by Plan 2f (owner 2026-12-20); the rows Band, P, Week km, Q days and E fill by `2026-12-21-test-question-decisions.md` (questions 2, 7, 9).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every FM plan is built from the book's 2Q program (Table 14.3, all 7 bands), fitted to the runner's input; the v0.2 FM generator is deleted.

**Architecture:** New folder `packages/core/src/plan/fm/`: `calendar.ts` (book weeks counted back from race day), `tables.ts` (2Q cells as structured data), `sessions.ts` (one cell → steps, cut by the zone caps), `generate.ts` (weeks, volume, VDOT blocks, placement, race week, E fill). `generate.ts` takes a `TwoQProgram` description (native weeks, bands, VDOT offsets) so 2e-b adds the 4-week cycle and Final 12 as data, not as new generators. `generatePlan` routes FM there. Approved decisions D1–D19 and the week patterns are in `docs/superpowers/plans/2026-12-14-plan-2e-fm-book.md`.

**Tech Stack:** TypeScript strict (`noUncheckedIndexedAccess`), Vitest (core), Jest (mobile).

**Spec:** `docs/spec.md` 7.3. Overview with decisions: `docs/superpowers/plans/2026-12-14-plan-2e-fm-book.md`. Book data: `docs/research/book-notes/ch14-summary.md` section 2.2, Table 14.3 (git-ignored, re-checked against the photos 2026-12-14).

## Owner ruling (2026-12-14)

**Q-a1. FM peak cap by runs/week.** `VOLUME.peakCapKm` (3/4/5/6 runs → 45/65/85/110 km, CHOSEN) also cuts the runner's **current** km: a runner at 150 km/week with 6 runs gets a 110 km plan, and Table 14.3 bands 5–7 (≥ 138 km) are never used.
**Approved by the owner 2026-12-14:** same as HM: keep the runner's km when it is above the cap; the cap only limits growth. `levelAt` starts at `currentKm` instead of `min(currentKm, cap)`. Bands 5–7 become reachable from 138 km.

## Global Constraints

- Every threshold lives in `packages/core/src/rules.ts` with a `[DANIELS|OTHER|CHOSEN]` label (`rules.test.ts` enforces it). Book cells live in `plan/fm/tables.ts` with a page label per band, as numbers, no book text (D11).
- `packages/core` imports no UI or Supabase.
- No DB schema or RLS change. New week fields go into `plans.weeks` (jsonb); there is no session column for a flag, so optional dates are stored on the week (see Task 1).
- Never disable a test or lint rule. Before a task is done: `npm test`, `npm run typecheck`, `npm run lint` from the repo root, all green.
- No commit by the agent: each task ends with a suggested commit message; the owner reviews and commits. No `Co-Authored-By` line.
- Weekday: 0 = Monday … 6 = Sunday. 1 mile = 1.609 km (D1).

## Decisions this plan applies (from the approved overview, plus my calls marked CHOSEN)

| Topic | Rule |
| --- | --- |
| Calendar | Book week `w` (weeks to race) = the 7 days from `race − 7w` to `race − 7w + 6`. Week 1 also holds race day (8 days). Leftover days at the start: < 4 → week 0 (E only, `buildWeek0`), ≥ 4 → a partial first week. Calendar index `i` of `n` ↔ weeks to race `n − i + 1`. [DANIELS p319–323: Q1 on the race weekday, race week days 7…1] |
| Native length | 18 weeks. Fewer: the last N weeks (D7). More: base weeks first (D8). |
| Band | By P (D3): ≤ 65 → 1, ≤ 89 → 2, ≤ 113 → 3, ≤ 137 → 4, ≤ 162 → 5, ≤ 194 → 6, else 7 (book gaps 64/66, 161/163 go down). |
| P | Staircase level of week `n − 1` (the last week before race week): `levelAt(currentKm, runs, n − 1)` (spec "P = the staircase peak"; Q-a1 changes `levelAt`). |
| Week km | Book week: `floor(min(p × P, levelAt(week)))` (D4); partial week × days/7. Base week: `levelAt(week)`. Race week: sum of its sessions. |
| Training VDOT | Weeks to race 18–13: VDOT − 2; 12–7: − 1; 6–1: VDOT. Base weeks: − 2. Stored as `Week.vdot`; paces of a week come from it. [DANIELS p321] |
| Phase field | Week 0 `pre`; base `I`; weeks 18–13 `II`, 12–7 `III`, 6–1 `IV` (the VDOT blocks); `taper` = weeks 2–1. CHOSEN (the field only labels; `maxQualityPerWeek` FM = 2 outside `pre`/`I`). |
| Q days | Q1 on the long-run day inside the book week window; Q2 = Q1 + 3 days, wrapping inside the window (D5). |
| Cells → steps | Miles × 1.609, step km rounded to 0.1 (D1). The cell's own E pieces are its warm-up / cool-down: no `wrapQ` (CHOSEN, book cells print them). "OR" cells: the first option (CHOSEN). |
| Caps | Per zone total of a cell: M `zoneLimitKm('M')`, T `zoneLimitKm('T')`, I and R `zoneLimitKm`; a cell with I and R halves each, T + I + R a third each [DANIELS p354; spec combos]. T inside an E or M session is not a combo (book prints those totals). Over the cap: drop reps / shorten blocks from the end of the cell (D2). A zone left under its floor (alone: T 3, I 2.4, R 1.6 km; in a combo: T 1.6, I 1, R 0.8) is removed; no fast piece left → E + strides day (D2). |
| Continuous T | A block over 20 min becomes `ceil(time / 20 min)` equal reps, rest `floor(rep min / 5)` min (D13). |
| Long cells | "continuous E" cells are `kind: 'long'`, km = min(printed km or minutes at E slow, the week's long-run cap). Every other Q cell is `kind: 'quality'`. |
| Race week | Days 7…1 by the band's minutes; day 5 = the band's Q2 cell (D10). Ranges take the upper value (30–40 → 40, 0–20 → 20, 20–30 → 30) CHOSEN. Runs kept in this order until runs/week is used: day 7, day 5, day 6, day 4, day 3, day 1, day 2 (CHOSEN, like HM). |
| Strides | 6 × 20 s on the E days at Q1 + 1 and Q1 + 6 (nearest E day if taken); none in weeks 2–1; base weeks too. [DANIELS p320, p355] |
| Optional | Bold cells: `Session.optional = true` (D6), stored as `Week.optionalDates` in the row mapping. |
| E fill | `easyFill` with the week's left km, min 30 min, cap = this week's long run (else the last one). |

## Review Focus

1. **Low volume (30–45 km, band 1, 5 runs):** most M and T pieces are cut; cells with nothing left become E + strides and the plan stays valid. Test in Task 4.
2. **Race not on Sunday / long-run day ≠ race weekday:** Q1 sits on the long-run day inside each book week, Q2 three days later, no two hard days in a row across weeks. Test in Task 4.
3. **Partial first week or week 0 before a short plan (12 weeks):** the plan starts at book week 12 with no base week; week 0 is E only. Test in Task 4.
4. **Above the runs cap (150 km, 6 runs):** band 5 is used (Q-a1). Test in Task 4.
5. **Stored and read back:** a saved plan keeps `vdot` and the optional dates after `toPlanRows` → `fromPlanRows`. Test in Task 6.

---

### Task 1: Types, input and the FM calendar

**Files:**
- Modify: `packages/core/src/plan/types.ts`, `packages/core/src/plan/index.ts`
- Create: `packages/core/src/plan/fm/calendar.ts`
- Test: `packages/core/test/plan/fm/calendar.test.ts`

**Interfaces:**
- Produces:
  - `type FmPlanId = '2Q'` (2e-b … 2e-d extend it); `PlanInput.fmPlan?: FmPlanId` (absent = `'2Q'`).
  - `Week.vdot?: number` (training VDOT of the week), `Session.optional?: true`.
  - `fmCalendar(today: IsoDate, raceDate: IsoDate): PlanCalendar` — weeks start on the race weekday; the last week is 8 days and ends on race day.
  - `weeksToRace(n: number, index: number): number` = `n − index + 1`.

- [ ] **Step 1: Write the failing tests**

```ts
describe('fmCalendar', () => {
  it('starts every week on the race weekday; race week holds days 7…1 and race day (8 days)', () => {
    const c = fmCalendar('2026-12-27', '2027-05-02'); // Sunday → Sunday, 126 days
    expect(c.week0).toBeNull();
    expect(c.weeks).toHaveLength(18);
    expect(c.weeks[0]).toEqual({ index: 1, start: '2026-12-27', days: 7 });
    expect(c.weeks.at(-1)).toEqual({ index: 18, start: '2027-04-25', days: 8 });
  });
  it('makes < 4 leftover days week 0 and ≥ 4 a partial week 1 (race Wednesday)', () => {
    expect(fmCalendar('2027-01-04', '2027-04-07').week0).toEqual({ start: '2027-01-04', days: 2 });
    expect(fmCalendar('2027-01-01', '2027-04-07').weeks[0]).toEqual({ index: 1, start: '2027-01-01', days: 5 });
  });
});
describe('weeksToRace', () => {
  it('counts the last calendar week as week 1', () => {
    expect([weeksToRace(18, 1), weeksToRace(18, 18), weeksToRace(22, 1)]).toEqual([18, 1, 22]);
  });
});
```

- [ ] **Step 2: Run `npm test -w packages/core -- fm/calendar` — Expected: FAIL (module not found).**
- [ ] **Step 3: Implement.** `fmCalendar` = `raceCalendar(today, addDays(raceDate, −1))` with the last week's `days + 1`. Add the type fields with one-line doc comments; export from `plan/index.ts`.
- [ ] **Step 4: Run the test — Expected: PASS. Run `npm run typecheck` — Expected: 0 errors.**
- [ ] **Step 5: Suggested commit:** `feat(core): FM calendar counted back from race day, week VDOT and optional flag`

---

### Task 2: 2Q cells as data (Table 14.3, all bands)

**Files:**
- Create: `packages/core/src/plan/fm/tables.ts`
- Modify: `packages/core/src/rules.ts` (`FM_2Q`)
- Test: `packages/core/test/plan/fm/tables.test.ts`

**Interfaces:**
- Produces:

```ts
/** One piece of a book cell, in the book's units (miles, minutes, metres). */
export type Piece =
  | { z: 'E' | 'M' | 'T'; mi: number }           // continuous, miles
  | { z: 'E'; min: number }                       // E by minutes ("30 min E", "3 min E" between T)
  | { z: 'L'; km?: number; maxMin?: number }      // continuous long E: "90–110 min" → maxMin 110; "29 km"; "< 26 km & < 120 min"
  | { rest: number }                              // standing rest in minutes after the previous piece
  | { x: number; rep: Rep; rec?: Rec };
export type Rep = { z: 'T'; mi: number } | { z: 'T' | 'I' | 'R'; m: number } | { z: 'I' | 'R'; min: number };
export type Rec = { restMin: number } | { jogMin: number } | { jogM: number };
/** `mi`: the printed session total in miles (data check only). */
export type Cell = { pieces: Piece[]; optional?: true; mi?: number };
export type Week2Q = { p: number; q1: Cell; q2: Cell };
/** Race week: E minutes by days before race; day 5 is `q2`. */
export type RaceWeek2Q = { minutes: { 7: number; 6: number; 4: number; 3: number; 2: number; 1: number }; q2: Cell };
export type Band2Q = { maxKm: number; page: string; weeks: Record<BookWeek, Week2Q> /* BookWeek = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 */; race: RaceWeek2Q };
export const TABLE_2Q: readonly Band2Q[]; // 7 bands, ascending maxKm (last: Infinity)
export const bandOf = (peakKm: number): Band2Q;
```

- `FM_2Q` in `rules.ts` [DANIELS p319–334; offsets p321; strides p320]: `{ nativeWeeks: 18, mileKm: 1.609, vdotOffset: [[13, -2], [7, -1], [1, 0]] /* [from weeks-to-race, offset] */, q2AfterQ1Days: 3, strides: { count: 6, durationS: 20, q1Offsets: [1, 6], noneFromWeek: 2 }, raceWeekKeep: [7, 5, 6, 4, 3, 1, 2], baseWeekStridesDays: 2 }`.

Transcription rules (from the notes, with the approved readings): `**…**` → `optional: true`; "w/ n min rest" → `restMin`, "jg" → `jogMin` / `jogM`; "OR" → first option only; "H" (band 6 wk 17) → I by minutes; "1 I" → 1 mile (1,609 m); D15 typos fixed (band 3 race day 1 = 3). Ranges take the upper value.

- [ ] **Step 1: Write the failing tests**

```ts
const cellMi = (c: Cell) => c.pieces.reduce((s, p) => s + ('mi' in p ? p.mi : 'x' in p && 'mi' in p.rep ? p.x * p.rep.mi : 0), 0);
const allDistance = (c: Cell) => c.pieces.every((p) => ('z' in p && 'mi' in p) || ('x' in p && 'mi' in p.rep) || 'rest' in p);

it('has 7 bands with weeks 18…2 and a race week', () => {
  expect(TABLE_2Q.map((b) => b.maxKm)).toEqual([65, 89, 113, 137, 162, 194, Infinity]);
  for (const b of TABLE_2Q) expect(Object.keys(b.weeks).map(Number).sort((a, c) => a - c)).toEqual(range(2, 18));
});
it('matches the printed session total wherever a cell is all distance', () => {
  for (const b of TABLE_2Q) for (const w of Object.values(b.weeks)) for (const c of [w.q1, w.q2]) {
    if (allDistance(c) && c.mi !== undefined) expect(cellMi(c)).toBeCloseTo(c.mi, 5);
  }
});
it('keeps the book P fractions (bands 4 and 5, wk 18…2)', () => {
  const p = (i: number) => range(2, 18).reverse().map((w) => TABLE_2Q[i]!.weeks[w as 18].p);
  expect(p(3)).toEqual([.8, .8, .9, .9, .9, .8, 1, .9, .8, 1, .9, .9, 1, .9, .8, .8, .7]);
  expect(p(4)).toEqual([.8, .8, .9, .9, .8, .9, 1, 1, .8, 1, 1, .9, 1, .8, .9, .8, .7]);
});
it('marks the bold cells optional (band 2: Q1 wk 17, 9, 5; Q2 wk 15, 12, 7, 3; band 6 wk 9 Q1)', () => {
  const opt = (b: number) => range(2, 18).flatMap((w) => (['q1', 'q2'] as const).filter((q) => TABLE_2Q[b]!.weeks[w as 18][q].optional).map((q) => `${w}${q}`));
  expect(opt(1).sort()).toEqual(['12q2', '15q2', '17q1', '3q2', '5q1', '7q2', '9q1']);
  expect(opt(5)).toContain('9q1');
});
it('picks the band by P, gaps going down', () => {
  expect([40, 65, 66, 89, 90, 137, 138, 162, 163, 194, 195].map((k) => TABLE_2Q.indexOf(bandOf(k)))).toEqual([0, 0, 1, 1, 2, 3, 4, 4, 5, 5, 6]);
});
it('spot-checks cells against the book', () => {
  expect(TABLE_2Q[0]!.weeks[18].q1.pieces).toEqual([{ z: 'E', mi: 3 }, { z: 'M', mi: 4 }, { z: 'T', mi: 1 }, { z: 'M', mi: 1 }, { z: 'E', mi: 2 }]);
  expect(TABLE_2Q[0]!.race.q2.pieces).toEqual([{ z: 'E', mi: 2 }, { x: 5, rep: { z: 'T', m: 800 }, rec: { jogMin: 2 } }, { z: 'E', mi: 1 }]);
  expect(TABLE_2Q[2]!.race.minutes[1]).toBe(30);
  expect(TABLE_2Q[1]!.weeks[16].q1.pieces).toEqual([{ z: 'L', maxMin: 120 }]);
  expect(TABLE_2Q[2]!.weeks[16].q1.pieces).toEqual([{ z: 'L', km: 26, maxMin: 120 }]);
});
```

(`range(a, b)` is a test helper returning a..b inclusive.)

- [ ] **Step 2: Run `npm test -w packages/core -- fm/tables` — Expected: FAIL (module not found).**
- [ ] **Step 3: Transcribe all 7 bands from `ch14-summary.md` Table 14.3 into `tables.ts`** with the `Piece` constructors as plain object literals; one comment line per band with its page range; add `FM_2Q` to `rules.ts` with its label.
- [ ] **Step 4: Run the tests — Expected: PASS (the printed-total test catches transcription slips). Run `npm test -w packages/core -- rules` — Expected: PASS.**
- [ ] **Step 5: Suggested commit:** `feat(core): Daniels 2Q marathon cells (Table 14.3, 7 bands) as data`

---

### Task 3: One cell → a session

**Files:**
- Create: `packages/core/src/plan/fm/sessions.ts`
- Test: `packages/core/test/plan/fm/sessions.test.ts`

**Interfaces:**
- Consumes: `Cell`, `Piece` (Task 2); `zoneLimitKm`, `kmForMinutes`, `floorTo` (`limits.ts`); `QUALITY_LIMITS`, `HM_SESSIONS.combo.floorKm` (reused as the combo floors), `SESSION_TEMPLATES.T.restS`.
- Produces:
  - `type FmCtx = { weekKm: number; paces: ZonePaces; longCapKm: number }`
  - `type FmSession = { kind: 'long' | 'quality'; steps: Step[]; optional?: true } | { kind: 'easy' }`
  - `fmSession(cell: Cell, ctx: FmCtx): FmSession`

Step shapes: E / M / T by miles → `{ zone, distanceM: round(mi × 1609, to 100 m) }`; E by minutes → `{ zone: 'E', durationS, distanceM: kmForMinutes(min, E.slow) × 1000 }`; standing rest → `recoveryS` on the previous step; reps → `{ zone, distanceM, repeat, recoveryS | recoveryM }`, reps by minutes add `durationS` and `distanceM = floor(s / pace × 1000)`.

Cut order: for each fast zone over its cap, take reps off the last rep group of that zone, else shorten the last continuous block of that zone in 0.5 km steps (to 0 → removed), then the one before.

- [ ] **Step 1: Write the failing tests** (VDOT 50 paces via `pacesForVdot`; numbers below assume them)

```ts
it('converts miles: band 1 wk 18 Q1 at a big week keeps its shape', () => {
  const s = fmSession(TABLE_2Q[0]!.weeks[18].q1, ctx(120));
  expect(s).toMatchObject({ kind: 'quality' });
  expect(s.kind !== 'easy' && s.steps.map((x) => [x.zone, x.distanceM])).toEqual([['E', 4800], ['M', 6400], ['T', 1600], ['M', 1600], ['E', 3200]]);
});
it('cuts M from the end of the cell to the M cap (30% of 20 km = 6 km): 4M + 1M → 6.0 km M', () => {
  const s = fmSession(TABLE_2Q[0]!.weeks[18].q1, ctx(20)) as Session;
  expect(s.steps.filter((x) => x.zone === 'M').map((x) => x.distanceM)).toEqual([6000]); // last 1M dropped, 6.4 → floor to 0.5 km
  expect(zoneKm(s, 'T')).toBe(0); // 1.6 km < T floor 3 → removed
});
it('splits a continuous T over 20 min into equal reps, 1 min rest per 5 min (D13)', () => {
  const s = fmSession({ pieces: [{ z: 'E', mi: 2 }, { z: 'T', mi: 4 }, { z: 'E', mi: 1 }] }, ctx(150));
  const t = s.kind !== 'easy' ? s.steps.find((x) => x.zone === 'T') : undefined;
  expect(t).toMatchObject({ repeat: 2, recoveryS: 120 }); // 6.4 km ≈ 27 min at VDOT 50 → 2 × 13.6 min, 2 min rest
});
it('halves I and R in an I + R cell (DANIELS p354): band 2 wk 17 Q2 at 80 km', () => {
  const s = fmSession(TABLE_2Q[1]!.weeks[17].q2, ctx(80)) as Session; // 5 × 3 min I + 6 × 1 min R
  const p = pacesForVdot(50);
  const iRep = Math.floor((180 / p.I) * 1000) / 1000;
  expect(zoneKm(s, 'I')).toBeCloseTo(Math.min(5, Math.floor(3.2 / iRep)) * iRep, 3); // I cap 8% / 2
  expect(zoneKm(s, 'R')).toBeLessThanOrEqual(2 + KM_EPS); // R cap 5% / 2
});
it('turns a cell with no fast piece left into an E + strides day', () => {
  expect(fmSession({ pieces: [{ z: 'E', mi: 2 }, { x: 2, rep: { z: 'T', mi: 1 }, rec: { restMin: 1 } }, { z: 'E', mi: 2 }] }, ctx(20))).toEqual({ kind: 'easy' });
});
it('makes continuous E cells long runs, capped by the week long-run cap', () => {
  expect(fmSession({ pieces: [{ z: 'L', maxMin: 110 }] }, { ...ctx(80), longCapKm: 18 })).toEqual({ kind: 'long', steps: [{ zone: 'E', distanceM: 18000 }] });
});
it('keeps the optional flag', () => {
  expect(fmSession(TABLE_2Q[1]!.weeks[17].q1, ctx(80))).toMatchObject({ optional: true });
});
```

- [ ] **Step 2: Run `npm test -w packages/core -- fm/sessions` — Expected: FAIL.**
- [ ] **Step 3: Implement `fmSession`** following the cut order above; reuse `zoneLimitKm`; continuous T split uses `QUALITY_LIMITS.T.maxContinuousMinutes`.
- [ ] **Step 4: Run — Expected: PASS.**
- [ ] **Step 5: Suggested commit:** `feat(core): build an FM session from a book cell, cut by the zone caps`

---

### Task 4: The 2Q generator and the FM route

**Files:**
- Create: `packages/core/src/plan/fm/generate.ts`
- Modify: `packages/core/src/plan/generate.ts` (route only), `packages/core/src/plan/validate.ts`, `packages/core/src/plan/volume.ts` (Q-a1)
- Test: `packages/core/test/plan/fm/generate.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3; `buildWeek0`, `easyFill`, `easyCapKm`, `longRunKm`, `longestRecentKm`, `minEasyRunKm`, `levelAt`, `pacesForVdot`.
- Produces: `type TwoQProgram = { id: FmPlanId; nativeWeeks: number; bands: readonly Band2Q[]; vdotOffset: readonly (readonly [number, number])[] }`; `generateTwoQ(input: PlanInput, program: TwoQProgram): Plan`; `generateFmPlan(input: PlanInput): Plan` (switch on `input.fmPlan`, today only `'2Q'`); `generatePlan` returns it for `goal === 'FM'`. `Plan.fmPlan?: FmPlanId` is set on FM plans. `validatePlan` takes each week's paces from `w.vdot ?? input.vdot`; `maxQualityPerWeek(FM)` = 0 in `pre` / `I`, else 2.

Per calendar week (index `i`, `w = weeksToRace(n, i)`):
1. `vdot` from `FM_2Q.vdotOffset`; `paces = pacesForVdot(vdot)`.
2. `w > 18` → base week: km `levelAt`, E runs only, strides on 2 days.
3. `w = 1` → race week (Decisions table).
4. else: km = `floor(min(p × P, levelAt(i)))` (× days/7 when partial); Q1 date = first day of the window with weekday `longRunDay`; Q2 = Q1 + 3 wrapping inside the window; `fmSession` for each (long cap from `longRunKm` with `goal: 'FM'`); an `easy` result joins the E days with strides; E days fill up to runs/week, strides per `FM_2Q.strides`; `easyFill` the rest.
5. `Plan.peakKm` = P; `maxLongRunKm` = longest `long` session.

- [ ] **Step 1: Write the failing tests**

```ts
const base: PlanInput = { goal: 'FM', today: '2026-12-27', raceDate: '2027-05-02', goalTimeS: 3 * 3600 + 30 * 60, runsPerWeek: 6, longRunDay: 6, currentKmPerWeek: 80, longestRunKm: 26, canRun5k: true, vdot: 50 };

it('follows 2Q: Q1 Sundays at race − 7w, Q2 three days later, valid', () => {
  const plan = generatePlan(base);
  expect(validatePlan(plan, base)).toEqual([]);
  const w18 = plan.weeks[0]!;
  expect(w18.sessions.filter((s) => s.kind !== 'easy').map((s) => s.date)).toEqual(['2026-12-27', '2026-12-30']);
});
it('uses VDOT − 2, − 1, 0 by block (DANIELS p321)', () => {
  expect(generatePlan(base).weeks.map((w) => w.vdot)).toEqual([...Array(6).fill(48), ...Array(6).fill(49), ...Array(6).fill(50)]);
});
it('sizes weeks by min(p × P, staircase)', () => {
  const plan = generatePlan(base); const P = levelAt(80, 6, 17); // band 2 → P ≤ 89
  expect(plan.peakKm).toBe(P);
  for (const [i, p] of [[1, 0.8], [7, 1.0], [17, 0.9]] as const) expect(plan.weeks[i - 1]!.km).toBe(Math.floor(Math.min(p * P, levelAt(80, 6, i))));
});
it('ends with the race week by minutes, day 5 the short T, the race on day 0', () => {
  const last = generatePlan(base).weeks.at(-1)!; // band 2: 90, 60, Q2, 50, 40, 20, 30 min; 6 runs keep days 7, 5, 6, 4, 3, 1
  expect(last.sessions.map((s) => [daysBetween(s.date, base.raceDate), s.kind])).toEqual(
    [[7, 'easy'], [6, 'easy'], [5, 'quality'], [4, 'easy'], [3, 'easy'], [1, 'easy'], [0, 'race']]);
  expect(last.sessions[0]!.steps[0]).toMatchObject({ zone: 'E', durationS: 90 * 60 });
});
it('marks optional sessions on the bold weeks (band 2: 17, 15, 12, 9, 7, 5, 3)', () => {
  const plan = generatePlan(base);
  expect(plan.weeks.filter((w) => w.sessions.some((s) => s.optional)).map((w) => 19 - w.index)).toEqual([17, 15, 12, 9, 7, 5, 3]);
});
it('has strides on 2 E days a week, none in weeks 2–1', () => {
  const strideDays = (w: Week) => w.sessions.filter((s) => s.kind === 'easy' && s.steps.length > 1).length;
  expect(generatePlan(base).weeks.map(strideDays)).toEqual([...Array(16).fill(2), 0, 0]);
});
it('takes the last 14 book weeks for a 14-week plan, and adds E-only base weeks before a 22-week plan', () => {
  const short = generatePlan({ ...base, today: '2027-01-24' }); // 14 weeks
  expect(short.weeks[0]!.vdot).toBe(48); // book week 14
  const long = generatePlan({ ...base, today: '2026-11-29' }); // 22 weeks
  expect(long.weeks.slice(0, 4).every((w) => w.phase === 'I' && w.sessions.every((s) => s.kind === 'easy'))).toBe(true);
  expect(long.weeks[4]!.sessions.filter((s) => s.kind !== 'easy')).toHaveLength(2); // book week 18
});
// Review Focus
it('stays valid at 30–45 km with 5 runs (band 1, cut cells become E + strides)', () => {
  for (const km of [30, 45]) { const i = { ...base, currentKmPerWeek: km, longestRunKm: 12, runsPerWeek: 5 as const }; expect(validatePlan(generatePlan(i), i)).toEqual([]); }
});
it('keeps Q1 on a Saturday long-run day before a Sunday race, and stays valid for a Wednesday race', () => {
  const sat = { ...base, longRunDay: 5 as const };
  expect(generatePlan(sat).weeks[0]!.sessions.filter((s) => s.kind !== 'easy').map((s) => s.date)).toEqual(['2026-12-29', '2027-01-02']); // Q2 wraps: Sat + 3 → Tue
  const wed = { ...base, raceDate: '2027-04-28' };
  expect(validatePlan(generatePlan(wed), wed)).toEqual([]);
});
it('starts at book week 12 with week 0 E only (12 weeks + 2 leftover days)', () => {
  const plan = generatePlan({ ...base, today: '2027-02-05' }); // 86 days
  expect(plan.weeks[0]).toMatchObject({ index: 0, phase: 'pre' });
  expect(plan.weeks[1]!.vdot).toBe(49); // book week 12
});
it('uses band 5 at 150 km with 6 runs (Q-a1)', () => {
  expect(generatePlan({ ...base, currentKmPerWeek: 150, longestRunKm: 32 }).peakKm).toBeGreaterThanOrEqual(150);
});
it('gives a valid plan across a grid: runs 3–6 × km 20, 45, 80, 120, 150 × weeks 12, 18, 26 × race Sun/Wed', () => {
  for (const c of grid) expect(validatePlan(generatePlan(c), c)).toEqual([]); // grid built from the listed values, longestRunKm = min(km, 30)
});
```

- [ ] **Step 2: Run `npm test -w packages/core -- fm/generate` — Expected: FAIL.**
- [ ] **Step 3: Implement `generateFmPlan`; route `generatePlan`; update `validatePlan` / `maxQualityPerWeek`; (Q-a1) `levelAt` start.**
- [ ] **Step 4: Run `npm test -w packages/core` — Expected: the new tests PASS; the v0.2 FM tests listed in Task 5 FAIL (they pin the old generator). Nothing else fails.**
- [ ] **Step 5: Suggested commit:** `feat(core): FM plans follow the book's 2Q program`

---

### Task 5: Remove the v0.2 FM generator and its rules; docs

**Files:**
- Modify: `packages/core/src/plan/generate.ts` (keep `generatePlan` as a router), `src/rules.ts`, `src/plan/volume.ts`, `src/plan/schedule.ts`, `src/plan/templates.ts`, `src/plan/index.ts`
- Delete: `src/plan/phases.ts`, `test/plan/phases.test.ts`
- Modify tests: `test/plan/generate.test.ts`, `test/plan/volume.test.ts`, `test/plan/schedule.test.ts`, `test/plan/templates.test.ts`, `test/plan/validate.test.ts`, `test/rules.test.ts`
- Docs: `docs/spec.md` 7.3, `docs/research/daniels-rules.md`

Delete every export left without a caller (`grep -rw` over `packages/` and `apps/` first): expected `phaseLengths`, `phaseOfWeek`, `weeklyKm`, `peakKm`, `weekPattern`, `longRun` (FM M variant), `PHASE_Q`, `Q_PER_WEEK`, `TAPER`, `PHASE_PRIORITY`, `VOLUME.recoveryEvery` / `lowBaseFraction` / `lowBaseMinPhaseI` / `minPhaseIII`, `DAY_PATTERN.twoQ` / `oneQ` (`restOrder` stays, HM uses it), `SESSION_TEMPLATES.fmLongM` / `taperQShare` / `raceWeekQDaysBefore` / `phaseIStrides`. `qualitySession` / `wrapQ` stay (the 5-week cycle sizes its sessions with them in 2e-c). `applyPostRaceRecovery` stays (spec: core keeps the race rule for later); its FM long-run-M test is rewritten with a hand-made session.

Test assertions removed, each replaced by a 2Q test in Task 4 or dropped with the rule:

| Test | Fate |
| --- | --- |
| generate: grid valid (FM path) | replaced by the Task 4 grid |
| generate: FM race Wednesday valid | replaced (Task 4 Review Focus 2) |
| generate: E capped at the long run (FM 45 km, 3 runs) | kept, rewritten on 2Q |
| generate: race week = last 7 days for a Mon–Sat race | dropped (race week is book days 7…1) |
| generate: review cases (recovery week N−1, …) | dropped (no recovery-week rule in 2Q) |
| generate: low-base Phase I | dropped (no FM phases) |
| volume: weeklyKm taper / recovery / partial-week / FM 85-75-50 | dropped with `weeklyKm`; `levelAt` step tests kept |
| phases: all | dropped with `phases.ts` |
| schedule: weekPattern | dropped |
| templates: longRun FM M | dropped |
| validate: FM Q per week by runs/week | rewritten: FM ≤ 2, 0 in base weeks |

Spec 7.3: replace "Sessions are generated from rules and limits; no book table or workout text is copied" with D11's wording; status line "FM follows Ch.14 2Q since Plan 2e-a; other FM programs in 2e-b…2e-d"; drop the FM Q-days CHOSEN lines superseded by D5; peak caps line per Q-a1. `daniels-rules.md`: one Plan 2e-a bullet with pages.

- [ ] **Step 1: Delete / rewrite the listed tests and code; run `npm test` — Expected: PASS.**
- [ ] **Step 2: Run `npm run typecheck` and `npm run lint` — Expected: 0 errors.**
- [ ] **Step 3: Update the two docs.**
- [ ] **Step 4: Suggested commit:** `refactor(core): remove the v0.2 FM generator and its CHOSEN rules`

---

### Task 6: Store the week VDOT and optional dates

**Files:**
- Modify: `apps/mobile/src/data/planRows.logic.ts`
- Test: `apps/mobile/src/data/__tests__/planRows.logic.test.ts`

**Interfaces:**
- Consumes: `Week.vdot`, `Session.optional` (Task 1).
- Produces: `WeekRow` gains `vdot?: number` and `optionalDates?: IsoDate[]`; `toPlanRows` writes them, `fromPlanRows` sets `optional: true` on sessions whose date is listed.

- [ ] **Step 1: Write the failing test**

```ts
it('keeps the week VDOT and optional sessions through rows and back (FM 2Q)', () => {
  const plan = generatePlan(input); // FM, 18 weeks
  const rows = toPlanRows(plan);
  expect(rows.p_weeks[0]).toMatchObject({ vdot: input.vdot - 2 });
  const back = fromPlanRows({ input, weeks: rows.p_weeks, peak_km: rows.p_peak_km, max_long_run_km: rows.p_max_long_run_km }, rows.p_sessions.map(toStored));
  expect(back.weeks.flatMap((w) => w.sessions.filter((s) => s.optional).map((s) => s.date)))
    .toEqual(plan.weeks.flatMap((w) => w.sessions.filter((s) => s.optional).map((s) => s.date)));
});
```

- [ ] **Step 2: Run `npm test -w apps/mobile -- planRows` — Expected: FAIL.**
- [ ] **Step 3: Implement the two mappings.**
- [ ] **Step 4: Run `npm test`, `npm run typecheck`, `npm run lint` from the root — Expected: all green.**
- [ ] **Step 5: Suggested commit:** `feat(mobile): store the FM week VDOT and optional sessions`

---

## Done when

- `generatePlan` for FM gives a 2Q plan that passes `validatePlan` across the Task 4 grid.
- No v0.2 FM code or CHOSEN FM rule left; spec 7.3 and `daniels-rules.md` updated.
- A sample plan (VDOT 50, 80 km, 6 runs, 18 weeks) is shown to the owner next to the book's band-2 table before the PR.
