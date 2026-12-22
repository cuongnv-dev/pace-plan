# PacePlan: Roadmap + Plan 1 (Foundation, VDOT, Pace screen) Implementation Plan

**Status (2026-12-14):** Plan 1 done (Tasks 1–8). Decision D1 (pace method) is replaced by Plan 2c (book Table 5.2 fit). Roadmap status lives in the table below.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship M1 steps 1 and 3 (spec section 5): a no-login VDOT calculator on the Pace screen, backed by a tested `packages/core`, on a monorepo with CI. The roadmap below lists the later plans; each is written in detail when its milestone week starts.

**Architecture:** npm workspaces monorepo. `packages/core` is pure TypeScript, consumed as source (no build step) by `apps/mobile` (Expo Router). Every threshold lives in `packages/core/src/rules.ts` with a source label. All UI strings live in `apps/mobile/src/i18n/vi.ts`, read through i18next (`t(key)`, keys and `{{params}}` type-checked; Vietnamese only); visual tokens in `apps/mobile/src/theme/themes.ts` (Unistyles 3, dark only), rules in `docs/design-system/pace-plan/UI-RULES.md`.

**Tech Stack:** Node 22 LTS, npm workspaces, TypeScript (strict), Vitest (core), Expo SDK latest at setup time + Expo Router + jest-expo + React Native Testing Library (app), ESLint flat config + typescript-eslint, GitHub Actions.

**Spec:** `docs/spec.md` (v0.2) and `docs/research/daniels-rules.md`. Read both. UI rules: spec section 10, "UI design" (lands with PR #2).

## Global Constraints

- iPhone only. Km only. UI in Vietnamese; every string in one file. Zone letters stay `E/M/T/I/R`. Pace is written `5:12/km`.
- `packages/core` never imports React, React Native, Expo or Supabase.
- Every rule constant in `rules.ts` carries a `[DANIELS Ch.x]`, `[OTHER]` or `[CHOSEN]` comment. No other file holds a threshold.
- Paces differ by at most 2 s/km from vdoto2.com (spec 7.1). Never trade pace accuracy for schedule (spec 11).
- The app states that VDOT and paces are estimates, and says "based on the Jack Daniels method"; "VDOT" is never used as branding (spec 7.10).
- Custom distance 1500 m to 42.195 km; duration 3.5 min to 6 h (spec 7.2).
- Before a task is done: `npm test`, `npm run typecheck`, `npm run lint` all pass. Never disable a test or lint rule.
- No secrets or `.env` in git; Supabase keys from env vars. No schema/RLS change without the user's approval.
- Do not commit without the user's review (the user commits, or says "commit").
- Styling: Unistyles 3 `StyleSheet` in `*.styles.ts` + theme tokens; screen = UI + hook + styles (CLAUDE.md "UI code structure"); Bai Jamjuree for text with `tabular-nums` for numbers, DIN Condensed for big numbers; dark only; zone letter always shown next to its color.

## Review Focus

1. **Time typed as `1:45`** for an HM. Two parts always mean `mm:ss`, three mean `h:mm:ss`; `1:45` is 1 min 45 s, out of bounds, and the error says to type `1:45:00`. → Task 6 test `parseDuration`.
2. **Pace rounding at a minute boundary:** 299.6 s/km shows `5:00/km`, never `4:60/km`. → Task 6 test `formatPace`.
3. **Decimal comma** in a custom distance (`21,0975`) is read as 21.0975 km, the way Vietnamese users type it. → Task 6 test `parseKm`.
4. **Result date in the future** is rejected; a result older than 12 weeks still computes paces, with the 5K time-trial hint flag set. → Task 6 test `validateResult`.
5. **Extreme but in-bounds inputs** (42.195 km in 3.5 min, 1500 m in 6 h) never produce `NaN`, `Infinity` or a negative pace. → Task 4 and Task 5 grid tests.

---

## Roadmap (all of M1 and M2)

Each plan below is written as its own file under `docs/superpowers/plans/` when its week starts, after the previous plan is merged. Gates are hard stops that need the user.

| Plan | Spec scope | Status (2026-12-21) | Gates before start |
| --- | --- | --- | --- |
| **1. Foundation + VDOT + Pace screen** (this file) | 5.1, 5.3; 7.1; 7.2 input bounds and result age | Done (Tasks 1–8) | Decision D1 below |
| 2a. Plan generator + goal checks (core) — `2026-12-11-plan-2a-plan-generator.md` | 7.3, 7.4 | Done (Tasks 1–10). Its D2 rules are replaced by the book design through 2c–2e | — |
| 2b. Data + login — `2026-12-12-plan-2b-data-login.md` | 5.2 (Google, Apple; no email login); schema + RLS for results, VDOT history, plan, sessions, logs, disclaimer | Done (Apple sign-in with Plan 4) | — |
| 2c. Book paces — `2026-12-14-plan-2c-book-paces.md` | 7.1, 7.2 (design 5.1) | Done (PR #29) | — |
| 2d. Shared rules + HM generator (ch.13) — `2026-12-14-plan-2d-shared-rules-hm.md` | 7.3 shared rules and HM (design 5.2–5.4, 5.5 HM) | Done (PR #30) | — |
| 2e. FM plans (ch.14, six options) + plan suggestion (core) — `2026-12-14-plan-2e-fm-book.md` | 7.3 FM, plan suggestion (design 5.5, 5.6) | Done (PR #31) | — |
| 2f. Marathon sessions as printed — `2026-12-20-plan-2f-book-sessions-as-printed.md` | 7.3 FM | Done | — |
| 2g. Half marathon by the book's weeks — `2026-12-21-plan-2g-half-marathon-book-weeks.md` | 7.3 HM | Done | — |
| 3a. Create plan + Today — `2026-12-13-plan-3a-create-plan-today.md` | 5.4; Today and Plan screens; runner profile step, `profiles` table, plan choice (design 5.6–5.7) | Done (Tasks 1–9; Tasks 1–2 in PR #26, #27) | — |
| 3b. VDOT update, Pace history, Profile, reading pages — `2026-12-17-plan-3b-remaining-screens.md` | 5.6; 6 (Pace, Profile, reading pages); 7.5 (M1 rows); 7.10 | Done (Tasks 1–7) | Design `2026-12-17-remaining-m1-screens-design.md` approved |
| 4. M1 release — `2026-12-19-plan-4-m1-release.md` | EAS Build/Update, TestFlight, Maestro E2E for the main flow, Sentry, PostHog events (spec 12) | Approved 2026-12-19, in progress | Apple Developer account; Sentry/PostHog projects; terms and privacy policy read by someone who knows Vietnamese data law; privacy policy also on a public web page |
| 5. Apple Health sync — `2026-12-19-plan-5-apple-health-sync.md` | Section 8 HealthKit native module + matching; 7.6 | Code done 2026-12-19, database and TestFlight build too. Open: real-phone checks | Schema change approved (Task 2); a phone with real runs |
| Full app test and its fixes — `2026-12-21-full-app-test.md`, `2026-12-21-fix-test-findings.md`, `2026-12-21-test-question-decisions.md` | All of M1 and step 7 | Built 2026-12-21 | — |
| 7. Public App Store release — `2026-12-22-plan-7-app-store-release.md` | Version 1.0.0 in Vietnam, Apple token revocation (7.10) | Approved 2026-12-22, in progress | — |
| 5b. Run evaluation and feasibility | 7.5 (M2 rows); 7.7, 7.8, 7.9; the feel question; Ch.9 table gate | — | Plan 5 done; Schema for HRmax approved; Ch.9 table verified or dropped |
| 6. M2 AI coach | Section 9: 9a → 9b → 9c (cut 9c then 9b if late) | — | App Review 5.1.3 read; agent tools + eval scenarios designed |

Book check (2026-12-14): the owner approved `docs/superpowers/specs/2026-12-14-daniels-book-alignment-design.md`. It scopes in all six FM plans, a runner profile and plan choice for M1, so the M1 date (~2027-01-10) will slip; the owner chose scope over date.

If M1 runs late, Plan 3 reduces the Plan screen to a simple list (spec 11).

---

## Plan 1

### Decision D1 (accepted 2026-12-11 as provisional)

The user ordered the book; these constants are used until they are checked there, then `rules.ts` labels are updated.

The spec gives the VDOT formula but not how zone paces come from VDOT. Method from the D1 research (2026-12-11; all sources are excerpts or third-party calculators, to check in the book). Every constant goes in `rules.ts` and is accepted only if all fixtures pass at 2 s/km:

- Velocity at a fraction `p` of VDOT: solve `0.000104 v² + 0.182258 v − 4.60 = p × VDOT` for `v` (m/min).
- **M:** pace of the predicted race time at 42195 m: solve `vdotFromResult(42195, t) = VDOT`. `[DANIELS Ch.4: M = predicted marathon race pace]`
- **R:** ~~pace of the predicted race time at 1609.344 m (1 mile)~~ (missed vdoto2 by up to 3.1 s/km). **R = I − 15 s/km** (6 s/400 m): matches all 13 vdoto2 results; owner 2026-12-11, to check in the book.
- **T:** `p = 0.88`. `[DANIELS Ch.4, 83–88% or 85–88% depending on the source; single table value]`. Third-party check at VDOT 49.8: 4:16/km, matches.
- **I:** `p = 0.975`. `[DANIELS Ch.4, 95–100%; 0.975 fits the third-party check at VDOT 49.8 (3:55/km); 1.00 is off ~5 s]`.
- **E:** two constants (fast, slow), **fitted to the fixtures**, labeled `[CHOSEN, fitted to vdoto2.com <date>; Daniels range 59–74% Ch.4]`. Third-party range at VDOT 49.8 is ~65–70.5%, much narrower than 59–74%.
- **Low VDOT (2026-12-11):** at VDOT 30–33 vdoto2's T/I/R are 8–29 s/km faster than this method; no fixture between 34 and 39. Owner: block VDOT < 39 (`VDOT_LIMITS.min = 39`) until the book's low-VDOT rule is read, then lower to 25.
- **Risk:** VDOT < 40 (Daniels has a separate Table 5.3 for very low VDOT); I is the most sensitive zone (4–7 s/km between 97.5% and 100%).
- **Fallback:** if any zone misses 2 s/km, stop and show the user the worst errors by VDOT band. A per-band correction or any lookup table needs the user's approval first (copyright risk for a copied table).
- No lookup table ships in the app. Fixture values are typed by hand, test-only.

### File structure

```
package.json                     # workspaces, root scripts
.nvmrc                           # 22
eslint.config.js                 # flat config, typescript-eslint, all workspaces
tsconfig.base.json               # strict
.github/workflows/ci.yml         # npm ci, test, typecheck, lint
packages/core/
  package.json                   # "main": "src/index.ts", scripts test/typecheck
  tsconfig.json
  src/index.ts                   # public exports only
  src/rules.ts                   # every threshold, labeled
  src/vdot.ts                    # vdotFromResult, velocityAtVo2, raceTimeForVdot
  src/paces.ts                   # pacesForVdot, ZonePaces
  src/input.ts                   # parseDuration, parseKm, validateResult
  src/format.ts                  # formatPace, speedKmh
  test/fixtures/vdoto2.json      # captured reference data
  test/*.test.ts
apps/mobile/                     # create-expo-app (tabs template trimmed)
  src/app/_layout.tsx            # Expo Router root: theme provider + Stack without header; no tab bar before sign-in or plan creation (spec 10, owner 2026-12-11)
  index.ts                       # entry: theme/unistyles, then expo-router/entry
  metro.config.js                # withUnistylesConfig
  src/app/index.tsx              # route: re-exports screens/pace/PaceScreen
  src/screens/pace/              # PaceScreen.tsx (UI), usePaceScreen.ts (logic), PaceScreen.styles.ts, __tests__/
  src/components/<Name>/         # core components: <Name>.tsx + <Name>.styles.ts (+ use<Name>.ts if logic)
  src/theme/themes.ts            # dark tokens (UI-RULES.md)
  src/theme/unistyles.ts         # StyleSheet.configure (dark theme), type augmentation
  src/i18n/vi.ts                 # all Vietnamese strings (only locale)
  src/i18n/index.ts              # i18next init, lng vi
  src/i18n/i18next.d.ts          # key + param typing from vi.ts
```

### Task 1: Monorepo, core skeleton, CI

**Files:** Create `package.json`, `.nvmrc`, `tsconfig.base.json`, `eslint.config.js`, `.github/workflows/ci.yml`, `packages/core/{package.json,tsconfig.json,src/index.ts,src/rules.ts}`, `packages/core/test/rules.test.ts`.

**Interfaces:**
- Produces: workspace name `@paceplan/core`; root scripts `test` = `npm run test --workspaces --if-present`, `typecheck` = `npm run typecheck --workspaces --if-present`, `lint` = `eslint .`.
- Produces: `rules.ts` exports `RESULT_LIMITS = { minDistanceM: 1500, maxDistanceM: 42195, minDurationS: 210, maxDurationS: 21600 }` `[CHOSEN]` and `RESULT_AGE = { warnAfterDays: 42, staleAfterDays: 84 }` `[CHOSEN]`.

- [ ] **Step 1: Write the failing test** `packages/core/test/rules.test.ts`: `expect(RESULT_LIMITS.maxDistanceM).toBe(42195)`; `expect(RESULT_AGE.staleAfterDays).toBe(84)`.
- [ ] **Step 2: Run** `npm test` → FAIL (module not found).
- [ ] **Step 3: Implement** workspaces, configs, `rules.ts` (each constant with its label comment), `index.ts` re-export.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint` → all pass.
- [ ] **Step 5: CI** `ci.yml` on `pull_request` and push to `develop`: Node from `.nvmrc`, `npm ci`, then the three commands. Push the branch; the check is green.
- [ ] **Step 6: Hand off for commit** — `chore: monorepo, core skeleton, CI`.

### Task 2: Expo app scaffold

**Files:** Create `apps/mobile/` via `npx create-expo-app@latest apps/mobile` (default template, then delete demo screens), `apps/mobile/src/i18n/{vi.ts,index.ts,i18next.d.ts}`, `apps/mobile/src/screens/pace/__tests__/{usePaceScreen.test.ts,PaceScreen.test.tsx}`, `apps/mobile/src/i18n/__tests__/i18n.test.ts`.

**Interfaces:**
- Consumes: `@paceplan/core` as a workspace dependency (`"@paceplan/core": "*"`).
- Produces: `vi.ts` keys `tabs.pace`, `pace.title`, `pace.resultRange` (Task 8 adds `errors.*`, `warnings.*`, `zones.*`); components read text only via `useTranslation().t(key)`; unknown keys and missing/wrong `{{params}}` fail typecheck.

- [ ] **Step 1: Write the failing test** `PaceScreen.test.tsx`: render the Pace tab with RNTL; `expect(screen.getByText('Pace')).toBeOnTheScreen()` (literal text, proves the key resolves); a second test imports `RESULT_LIMITS` from `@paceplan/core` and expects `1500`.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** Expo Router tabs with one tab (Pace), jest-expo preset, workspace scripts `test`, `typecheck` (`tsc --noEmit`), lint covered by root config. Metro resolves the workspace package without extra config (SDK ≥ 52). Unistyles 3 (Metro integration, adaptive light/dark (superseded in Task 7: dark only), placeholder tokens) and the UI code structure rules (CLAUDE.md, ESLint) land here too; the Pace placeholder already follows screen + hook + styles.
- [ ] **Step 4: Run** all three commands → pass. `npx expo run:ios` (development build; Unistyles has native code, no Expo Go) opens the tab in the simulator.
- [ ] **Step 5: Hand off for commit** — `chore: Expo app scaffold with core import`.

User actions in the same week (spec 11, not code): create the Supabase project (keys stay out of git; add `apps/mobile/.env.example` with `EXPO_PUBLIC_SUPABASE_URL=` and `EXPO_PUBLIC_SUPABASE_ANON_KEY=` only), and check the ⚠ numbers in the book.

### Task 3: Reference fixtures from vdoto2.com

**Files:** Create `packages/core/test/fixtures/vdoto2.json`.

**Interfaces:**
- Produces the shape (all paces in s/km; convert per-400 m values × 2.5):

```json
{
  "capturedAt": "YYYY-MM-DD",
  "source": "https://vdoto2.com/calculator",
  "results": [
    { "distanceM": 5000, "durationS": 1200, "vdot": 49.8,
      "paces": { "E": { "fast": 0, "slow": 0 }, "M": 0, "T": 0, "I": 0, "R": 0 } }
  ]
}
```

- [ ] **Step 1:** The user reads the vdoto2.com terms and types the values by hand (no scraping): 13 results, 5K ×4, 10K ×3, HM ×3, FM ×3, spread so VDOT covers ~30 to ~85 with at least 3 below 40, plus one result giving VDOT ~52. Record VDOT and the training paces exactly as shown. Fixtures stay in `test/`, never bundled in the app.
- [ ] **Step 2:** Record `capturedAt`. Add a test that the file parses and has ≥ 10 results and one with `vdot` in [51.5, 52.5].
- [ ] **Step 3: Hand off for commit** — `test: vdoto2 reference fixtures`.

### Task 4: `vdotFromResult`

**Files:** Create `packages/core/src/vdot.ts`, `packages/core/test/vdot.test.ts`.

**Interfaces:**
- Produces: `vdotFromResult(distanceM: number, durationS: number): number`; `velocityAtVo2(vo2: number): number` (m/min, positive root); `raceTimeForVdot(distanceM: number, vdot: number): number` (seconds, bisection to 0.1 s).

- [ ] **Step 1: Write failing tests:**
  - `it.each(fixtures.results)` → `expect(vdotFromResult(r.distanceM, r.durationS)).toBeCloseTo(r.vdot, 1)` (±0.05; widen to ±0.1 only if vdoto2 rounds differently, and note it).
  - round trip: for VDOT 30, 45, 60, 75 and each of 5000/10000/21097.5/42195 m, `vdotFromResult(d, raceTimeForVdot(d, v))` is within 0.01 of `v`.
  - grid: distances {1500, 42195} × durations {210, 21600} give finite results; positive except 1500 m in 6 h (walking speed, the formula gives a negative VDOT). `raceTimeForVdot` returns NaN when no time in 60 s – 24 h gives the VDOT.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the spec 7.1 formulas (v in m/min, t in min).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Hand off for commit** — `feat(core): VDOT from a race result`.

### Task 5: `pacesForVdot`

**Files:** Create `packages/core/src/paces.ts`, `packages/core/test/paces.test.ts`; modify `rules.ts` (zone constants with labels).

**Interfaces:**
- Consumes: `velocityAtVo2`, `raceTimeForVdot` (Task 4).
- Produces: `type ZonePaces = { E: { fast: number; slow: number }; M: number; T: number; I: number; R: number }` (s/km, unrounded); `pacesForVdot(vdot: number): ZonePaces`.

- [ ] **Step 1: Write failing tests:** `it.each(fixtures.results)` → for every zone (and both E ends) `Math.abs(actual − expected) ≤ 2`; ordering `E.slow > E.fast > M > T > I > R` for VDOT `VDOT_LIMITS.min`..85 step 1 (fixture tolerance check only for fixtures with VDOT ≥ `VDOT_LIMITS.min`); all finite and positive.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** method D1 with T = 0.88, I = 0.975; fit only the two E constants against the fixtures and write them into `rules.ts` with the fit date. Add a test for the third-party check: VDOT 49.8 → M 4:32, T 4:16, I 3:55 (±2 s).
- [ ] **Step 4: Run** → PASS. If any zone misses 2 s/km: stop, report the worst errors to the user.
- [ ] **Step 5: Hand off for commit** — `feat(core): zone paces from VDOT`.

### Task 6: Input parsing, formatting, validation

**Files:** Create `packages/core/src/input.ts`, `packages/core/src/format.ts`, tests `input.test.ts`, `format.test.ts`.

**Interfaces:**
- Consumes: `RESULT_LIMITS`, `RESULT_AGE` (Task 1); `VDOT_LIMITS = { min: 39, max: 85 }` `[CHOSEN]` (added in Task 4, min raised from 25 in Task 5 until the book check, owner 2026-12-11); `vdotFromResult` (Task 4).
- Produces:
  - `parseDuration(text: string): number | null` — `mm:ss` or `h:mm:ss`, seconds; `null` on bad syntax.
  - `parseKm(text: string): number | null` — accepts `.` or `,`; returns meters.
  - `formatPace(secPerKm: number): string` — rounds to whole seconds first, returns `"5:12/km"`.
  - `speedKmh(secPerKm: number): number` — one decimal.
  - `type ResultCheck = { ok: true; warnings: Array<'resultAging' | 'resultStale'> } | { ok: false; error: 'distanceOutOfRange' | 'durationOutOfRange' | 'vdotOutOfRange' | 'dateInFuture' }`
  - `validateResult(input: { distanceM: number; durationS: number; date: string }, today: string): ResultCheck` — dates are `YYYY-MM-DD`; `resultAging` when age > 42 days, `resultStale` when > 84 days (stale also means "show the 5K time-trial hint" in Plan 3).
- [ ] **Step 1: Write failing tests:**
  - `parseDuration('20:00') === 1200`, `parseDuration('1:45:30') === 6330`, `parseDuration('1:45') === 105`, `parseDuration('20:75') === null`, `parseDuration('abc') === null`.
  - `parseKm('21,0975') === 21097.5`, `parseKm('10') === 10000`, `parseKm('') === null`.
  - `formatPace(312) === '5:12/km'`, `formatPace(299.6) === '5:00/km'`, `formatPace(299.4) === '4:59/km'`.
  - `speedKmh(300) === 12`.
  - `validateResult` at exact bounds 1500 m / 42195 m / 210 s / 21600 s → ok; 1499 m → `distanceOutOfRange`; 209 s → `durationOutOfRange`; VDOT below `VDOT_LIMITS.min` or above 85 (e.g. 5000 m in 25:40 ≈ VDOT 37, 1500 m in 6 h, 42195 m in 210 s) → `vdotOutOfRange`, exactly `VDOT_LIMITS.min` (39 until the book check) and 85 → ok; date tomorrow → `dateInFuture`; 43 days old → warning `resultAging`; 85 days → `resultStale`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Hand off for commit** — `feat(core): result input parsing and validation`.

### Task 7: Design system, theme and core components

**Order: run right after Task 2, before Task 3** (core components early for UI consistency; Tasks 3–6 do not depend on it). Requires PR #2 (ui-ux-pro-max skill) merged.

**Files:** Create `docs/design-system/pace-plan/MASTER.md` (generated); replace the placeholder tokens in `apps/mobile/src/theme/themes.ts`; `apps/mobile/src/theme/__tests__/themes.test.ts`; core components in `apps/mobile/src/components/<Name>/`: `AppText` (variants title/headline/body/caption/number/display/unit, tones muted/accent/danger/warning/onAccent), `Button` (variants primary/secondary, pressed/disabled), `TextField` (label, hint, error), `ChipGroup`, `ZoneBadge` (variant per zone E/M/T/I/R), `ScreenHeader`, `Section`, `ListRow`, `StatValue`, each with a render test. Redesigned after the owner's reference screens: `docs/design-system/pace-plan/UI-RULES.md`.

**Interfaces:**
- Produces: `themes.ts` exports `dark` (the only theme): `color.{bg,surface,surfaceRaised,separator,borderStrong,text,textMuted,accent,onAccent,danger,warning}`, `zone.{E,M,T,I,R}` (each `{ fg, bg }`), `space.{xs,sm,md,lg,xl}`, `radius.{sm,md,lg,pill}`, `font.{title,headline,body,caption,number,display,unit}` (number and display set `fontVariant: ['tabular-nums']`). Components read tokens only through Unistyles `StyleSheet.create((theme, rt) => …)`; no `useTheme()` hook.
- Produces: component props are the contract Task 8 and later plans use; screens never style raw `Text`/`Pressable`/`TextInput` directly.
- [ ] **Step 1:** Run `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "running training pace calculator fitness data-first calm" --design-system --stack react-native --persist -p "PacePlan" --output-dir docs`. Check the result fits the spec 10 UI rules; adjust the query once if it does not.
- [ ] **Step 2: Write failing test** `themes.test.ts`: every text token against bg, surface and surfaceRaised, and every `zone.*` pair, has contrast ≥ 4.5 (small WCAG contrast helper in the test file).
- [ ] **Step 3: Implement** `themes.ts` from UI-RULES.md, then the core components (test first for each: renders label, `accessibilityRole`, disabled/error state visible to the user). **Step 4: Run** → PASS; check on the simulator next to the reference screens.
- [ ] **Step 5: Hand off for commit** — `feat(mobile): design system, theme tokens and core components`.

### Task 8: Pace screen calculator

**Files:** Create `apps/mobile/src/components/ResultForm/` and `ZoneTable/` (shared from the start: Plan 3 reuses them for "Enter new result") (component + styles, `useResultForm.ts` for form state), modify `src/screens/pace/{PaceScreen.tsx,usePaceScreen.ts,PaceScreen.styles.ts}`, `src/i18n/vi.ts`; pure helpers in `*.logic.ts` if core does not cover them; tests in `src/screens/pace/__tests__/` and each component's `__tests__/`.

**Interfaces:**
- Consumes: `vdotFromResult`, `pacesForVdot`, `parseDuration`, `parseKm`, `validateResult`, `formatPace`, `speedKmh` from `@paceplan/core` (called only from hooks/logic, never from `*Screen.tsx`); Task 7 core components; `useTranslation`.
- Produces: `useResultForm({ onEdit?: () => void })` → `{ form, submit }`; `submit()` returns `{ ok: true; result: { distanceM: number; durationS: number; date: string }; warnings }` or `null` after showing the errors; `ResultForm` props `{ form: ResultFormModel }`. The screen owns the pinned "Tính" button and calls `submit()` (UI-RULES "Action buttons": the button sits outside the scroll view, so it cannot live inside the form). `ZoneTable` props `{ paces: ZonePaces }`. Plan 3 reuses all three for "Enter new result". Result date: native SwiftUI `DatePicker` from `@expo/ui` (no future dates, Vietnamese format).

Screen content: distance `ChipGroup` `5K | 10K | HM | FM | Khác` (custom shows a km field), time field (`mm:ss` / `h:mm:ss` hint), result date (default today), "Tính" button pinned at the bottom outside the scroll view (UI-RULES "Action buttons"). Result: VDOT (one decimal), then a `ListRow` per zone in a `Section`: `ZoneBadge` as leading, pace `min/km` as value, `km/h` and one sentence on its purpose as detail, spoken `accessibilityLabel` from the hook. Footer: estimate note and "based on the Jack Daniels method". No login.

Zone sentences (Vietnamese copy in `vi.ts` under `zones.*`; the user reviews the wording):
- E: chạy nhẹ, xây nền aerobic và hồi phục.
- M: pace thi đấu marathon.
- T: ngưỡng lactate, "khó mà thoải mái".
- I: chạm VO2max, mỗi lần 3–5 phút.
- R: tốc độ và kỹ thuật, lần ngắn, nghỉ đủ.

- [ ] **Step 1: Write failing tests** (RNTL):
  - enter 5K + `20:00` → shows the VDOT of the matching fixture to one decimal and five rows `E M T I R`; T row shows `formatPace(pacesForVdot(v).T)`.
  - `1:45` with HM → error text `t('errors.durationOutOfRange')` near the field (Review Focus 1); no table.
  - custom `21,0975` km + `1:45:00` → table shown (Review Focus 3).
  - 5K + `26:00` (VDOT below `VDOT_LIMITS.min`) → message `t('errors.vdotOutOfRange')` only: no table, no 5K time-trial guide (spec 7.2).
  - date 50 days ago → warning `t('warnings.resultAging')` and table still shown.
  - every zone row has `accessibilityLabel` containing the zone letter and pace.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5:** Run the ui-ux-pro-max pre-delivery checklist on the screen (simulator screenshots next to the reference screens); fix findings.
- [ ] **Step 6: Hand off for commit** — `feat(mobile): Pace screen calculator`.

### Done for Plan 1

All three commands pass in CI; the calculator matches vdoto2.com at 2 s/km on every fixture; the screen passes the skill checklist.
