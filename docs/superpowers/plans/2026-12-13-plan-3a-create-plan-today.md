# PacePlan Plan 3a: Create Plan, Tabs, Today and Plan Screens Implementation Plan

**Status (2026-12-15):** Tasks 1–2 done (PR #26, #27). Tasks 3–9 replace the old Tasks 3–6 after the book alignment (Plans 2c–2e). The owner answered decision D5 on 2026-12-15 and chose subagent-driven execution. The Plan screen layout (D5j) was chosen the same day from COROS and Runna screenshots. The owner approved this version the same day; tasks run one at a time, each reviewed and committed by the owner.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in runner turns their Pace result and runner profile into a saved HM or FM plan, then sees today's session and the plan by week with target paces.

**Architecture:**
- **Flow:** goal → runner profile → plan choice (FM only) → generating → review → Today. Each step is a route under `src/app/create-plan/`. A module-level draft (`src/data/planDraft.ts`) holds the typed values, so going back and forward loses nothing.
- **Logic:** all training logic comes from `@paceplan/core` (`suggestFmPlan`, `generatePlan`, `goalCheck`, `checkMinimums`). The app formats codes and numbers into Vietnamese.
- **Data:** the `src/data` layer of Task 2, plus one new table, `profiles`, for the optional personal fields.

**Tech Stack:** Expo SDK 58, expo-router 58, `@expo/ui` DatePicker, Unistyles 3, i18next, `@supabase/supabase-js`, jest-expo + RNTL, Vitest (core), pgTAP (database).

**Spec:** `docs/spec.md` 5 (M1 steps 2–4), 6 (Today, Plan), 7.2, 7.3, 7.4, 7.10, 10. Design: `docs/superpowers/specs/2026-12-14-daniels-book-alignment-design.md` 5.6–5.7; the spec wins where they differ (no free-time question).

## Decision D4 (approved 2026-12-13, still in force)

| # | Decision |
| --- | --- |
| a | 3a = tabs, create-plan flow, read-only Today and Plan. **3b** = logging, VDOT updates, Pace history and "Enter new result", Profile (sign out, delete account), completion %, Today log button, 5K time-trial guide. |
| b | `Stack.Protected`: signed out `index` (Pace) and `sign-in`; signed in `(tabs)`, `create-plan/*` and `session/[date]`. |
| c | The Pace result travels in `src/data/pendingResult.ts` (memory only). |
| d | No `vdot_history` row: creating a plan first saves the pending result, then its VDOT rounded to 1 decimal, then calls `create_plan`. The plan input uses the rounded VDOT. |
| e | With a `vdot_history` row, create-plan uses the latest VDOT and ignores a pending result. |
| f | Paces of a logged session come from the VDOT in force when it was logged (3b). **Replaced 2026-12-17:** there is no log; a session takes the VDOT applied on or before its date (spec 7.5). |
| g | The writes are not atomic. A retry after the VDOT was saved calls only the RPC. |
| h | Neither a pending result nor a VDOT: a notice and a button to the Pace tab. |
| k, l | Generating screen: 5 honest steps, one every 1000 ms, nothing saved, back cancels; then review with goal label, warnings and the disclaimer. |

D4i (book gate) is closed: the book check is done. D4j (form defaults) is replaced by D5c.

## Decision D5 (owner 2026-12-15)

| # | Decision | Why |
| --- | --- | --- |
| a | **Plan screen weeks are the plan's own weeks, not Mon–Sun.** The book weeks end on race day (HM) or start on the race weekday (FM, race week 8 days). Each week shows its date range. **Replaced (owner 2026-12-16): the screen shows Monday–Sunday weeks (spec 6).** | Spec 6 says Mon–Sun. Regrouping would split book weeks, so week km, "tuần hồi phục" and phase would no longer match the days shown. Spec 6 is updated. |
| b | **"Fast workouts in the last 6 weeks" is asked for FM only.** Consistent running is asked for both. | Only the FM suggestion uses the first answer. HM uses the second one (D5e). |
| c | Defaults: HM, race date today + 126 days (18 weeks), 4 runs, long run on Sunday. Fast workouts, consistent running and 5K start unset and must be answered. The disclaimer starts unticked every time. | 18 weeks is the native length of the Basic, 2Q and Final 18 plans. Safety and fitness answers are never pre-filled. |
| d | **An FM plan with a training week that has no session is still offered.** The Plan screen shows that week, empty, with "Không có buổi chạy" and no km figure. **Replaced (owner 2026-12-19): such a plan is hidden (spec 7.3).** | Owner's choice. Checked on 2026-12-15 over about 22,000 inputs: no error and no rule violation, but at 20 km/week with 5–6 runs, 2Q, 4-week and Final 12 can have 1–11 empty weeks. Never the default. |
| e | HM warning "no Phase I" is also shown when consistent running is `<4` weeks or missing. | Book p300; `goal.ts` left this for Plan 3a. |
| f | **A goal time faster than VDOT 85 is an input error.** | Typing `430` gives `4:30`, which core reads as 4 min 30 s and accepts today (≥ 3.5 min). The runner meant 4 hours 30. |
| g | Optional fields: name, birth year, sex (Nam / Nữ / Không nêu), weight, height. Form bounds: year 1920 to this year − 10, weight 30–200 kg, height 120–220 cm. They are saved when the runner taps "Tạo giáo án", before the plan, and pre-filled next time. | One save point. The upsert can be repeated safely, so a retry loses nothing. |
| h | On the FM choice screen, each offered plan that is not the suggested one has **one line saying why it is not the main choice**. The line comes from the rule that picked the default, so no new training rule is made. | Owner's choice. Core returns that rule as `pickedBy` (Task 3); the texts are in Task 6. |
| i | **No phase names (I–IV) on any screen**, HM included. | Owner's choice. |
| j | **Plan screen layout like Runna's calendar:** a summary on top, then one card per week with all its days open, one row per day, rest days included. A bar in the color of the session's main pace zone, with the zone letter in the title. Rows show the title and km only. | Owner's choice. Not taken: COROS circles and expand/collapse, estimated time, session shape, strength, training load, "Add", drag. The weekly km chart waits for 3b, when there is km run to show. |
| k | **Km on screen is the km of the sessions, not `week.km`** (owner 2026-12-16): week totals, the peak in the review and the Plan summary. The race is not counted. The warnings (`lowPeak`, `fmOverPredicts`) and all plan rules keep `week.km` / `peakKm`. | `week.km` is the planned budget. With few runs the sessions can hold much less: an HM plan with 3 runs at 60 km/week has a week of 64 planned km with 33 km of sessions. |

## Global Constraints

- iPhone only, km only, dark only. Every string lives in `apps/mobile/src/i18n/vi.ts`. Zone letters stay `E/M/T/I/R`. Pace is written `5:12/km`. Dates use the runner's local calendar day (`toIsoDate`).
- The app never computes paces or training rules itself. Thresholds live in `packages/core/src/rules.ts` with a source label.
- **Paces of a session come from `week.vdot ?? data.vdot`**: 2Q and the 4-week cycle train some weeks below the current VDOT (spec 7.3).
- The only schema change is the `profiles` table in Task 4. Plans and sessions are written only through `create_plan`.
- Personal fields never go to analytics or logs (spec 7.10).
- The app says "dựa trên phương pháp Jack Daniels"; "VDOT" is never branding. Plan descriptions are our own words, not book text.
- UI rules: CLAUDE.md "UI code structure" and `docs/design-system/pace-plan/UI-RULES.md`. Action buttons are pinned at the bottom. Every new screen passes the `ui-ux-pro-max` pre-delivery checklist at text sizes 1× and 1.5×.
- No new npm dependency without asking the owner.
- **All checks** = `npm test`, `npm run typecheck`, `npm run lint`; Task 4 also runs `npm run test:db` and `npm run test:functions`. Never disable a test or lint rule.
- Do not commit. End each task with the suggested commit message and the files to stage; the owner reviews and commits. No co-author trailer.

## Review Focus

1. **Goal time typed as `430` for a 4 h 30 marathon.** The form asks for the hours and does not continue. → Task 3 and Task 5 tests.
2. **The app stays open overnight.** Today shows the new day's session when the app comes back to the front. → Task 8 test.
3. **The runner goes back from the profile to change the race date.** Everything typed in the profile is still there. → Task 5 test.
4. **Saving fails after the first result was stored.** A retry adds no second result, even when the reload failed too. → Task 4 and Task 7 tests.
5. **Longest run longer than the weekly km, or entered in minutes.** The error shows on the longest-run field, in the unit the runner chose. → Task 5 test.

---

## File structure

```
packages/core/src/plan/{input,goal}.ts, fm/suggest.ts   # Task 3
supabase/migrations/<ts>_profiles.sql                   # Task 4
apps/mobile/src/
  app/create-plan/{index,profile,plans,generating,review}.tsx, app/session/[date].tsx
  data/planApi.ts, data/planDraft.ts
  hooks/useToday.ts                    # local date, refreshed when the app comes to the front
  components/DateField/                # the DatePicker row, taken out of ResultForm
  components/StatusView/               # loading, or error with "Thử lại"
  components/SessionCard/              # Today, session detail, 3b log
  screens/create-plan/                 # goal, race date, goal time
  screens/runner-profile/              # required profile + optional personal fields
  screens/plan-choice/                 # FM suggestion
  screens/plan-generating/
  screens/plan-review/                 # components/Checkbox
  screens/{today,plan,session}/
```

Suggested PRs: Task 3; Task 4; Tasks 5–7; Tasks 8–9.

---

### Tasks 1–2: done

Task 1 (protected routes, tabs, result hand-off) is PR #26. Task 2 (plan data layer) is PR #27. Later tasks use:
- `setPendingResult` / `getPendingResult` from `@/data/pendingResult`
- `usePlanData(): { status: 'loading' | 'ready' | 'error'; data: PlanData | null; reload(): Promise<void> }`
- `savePlan({ userId, input, plan, firstResult })`, `toPlanRows`, `fromPlanRows`

---

### Task 3: Core input checks for the form

**Files:**
- Modify: `packages/core/src/plan/input.ts`, `packages/core/src/plan/goal.ts`, `packages/core/src/plan/fm/suggest.ts`, `docs/spec.md` (7.2, 7.3, 7.4)
- Test: `packages/core/test/plan/{input,goal}.test.ts`, `packages/core/test/plan/fm/suggest.test.ts`

**Interfaces:**
- Produces `validateGoal(goal: Pick<PlanInput, 'goal' | 'today' | 'raceDate' | 'goalTimeS'>): PlanInputError[]`, returning only `raceTooSoon`, `raceTooFar` and `goalTimeOutOfRange`. `validatePlanInput` calls it, so the rules exist once.
- `goalTimeOutOfRange` is also returned when `vdotFromResult(RACE_DISTANCE_M[goal], goalTimeS) > VDOT_LIMITS.max` (D5f).
- `checkMinimums`: `hmNoPhaseI` is skipped only with ≥ 5 runs, ≥ 48 km **and** `consistentWeeks` of `'4-5'` or `'6+'` (D5e).
- `FmSuggestion` gains `pickedBy: 'noFast' | 'lowKm' | 'final18' | 'longWindow' | 'shortWindow' | 'fallback'`: the rule that chose `default`, in the order the code checks them (`noFast` wins over `lowKm`; cycle4 is `longWindow`, 2Q is `shortWindow`) (D5h).

- [ ] **Step 1: Write the failing tests.** Reuse each file's existing base inputs.

```ts
// input.test.ts
it('checks the goal step alone', () => {
  const g = { goal: 'FM' as const, today: '2026-12-15', raceDate: '2027-04-20', goalTimeS: 4 * 3600 };
  expect(validateGoal(g)).toEqual([]);
  expect(validateGoal({ ...g, raceDate: addDays(g.today, 83) })).toEqual(['raceTooSoon']);
  expect(validateGoal({ ...g, raceDate: addDays(g.today, 183) })).toEqual(['raceTooFar']);
});
it('rejects a goal time no runner can run: 4:30 read as 4 min 30 s (Review Focus 1)', () => {
  const g = { today: '2026-12-15', raceDate: '2027-04-20', goalTimeS: 270 };
  expect(validateGoal({ ...g, goal: 'FM' })).toEqual(['goalTimeOutOfRange']);
  expect(validateGoal({ ...g, goal: 'HM' })).toEqual(['goalTimeOutOfRange']);
});
// goal.test.ts: hm16 at 50 km/week and 5 runs
expect(checkMinimums({ ...hm16, consistentWeeks: '4-5' }, null).warn).not.toContain('hmNoPhaseI');
expect(checkMinimums({ ...hm16, consistentWeeks: '<4' }, null).warn).toContain('hmNoPhaseI');
expect(checkMinimums(hm16, null).warn).toContain('hmNoPhaseI'); // a missing answer counts as the least fit
// suggest.test.ts
it('says which rule picked the default (D5h)', () => { // `fit`: 80 km/week, 6 runs, 18 weeks, consistent 6+
  expect(suggestFmPlan(fit).pickedBy).toBe('shortWindow');
  expect(suggestFmPlan({ ...fit, today: '2026-11-29' }).pickedBy).toBe('longWindow');
  expect(suggestFmPlan({ ...fit, currentKmPerWeek: 130, longestRunKm: 32 }).pickedBy).toBe('final18');
  expect(suggestFmPlan({ ...fit, fastWorkouts6w: false, currentKmPerWeek: 35, longestRunKm: 15 }).pickedBy).toBe('noFast');
  expect(suggestFmPlan({ ...fit, currentKmPerWeek: 35, longestRunKm: 15 }).pickedBy).toBe('lowKm');
  expect(suggestFmPlan({ ...fit, consistentWeeks: '4-5' }).pickedBy).toBe('fallback');
});
```

- [ ] **Step 2:** Run `npm test -w packages/core`. Expected: the new tests FAIL. The existing line `expect(checkMinimums(hm16, null).warn).not.toContain('hmNoPhaseI')` contradicts D5e; the new assertions replace it.
- [ ] **Step 3:** Implement, and delete the `shortcut:` comment in `goal.ts`. Add D5e, D5f and D5h to spec 7.2–7.4, marked with the approval date.
- [ ] **Step 4:** Run all checks. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(core): goal-step checks, consistency in the HM warning, rule behind the suggested FM plan`.

### Task 4: `profiles` table and data layer

**Files:**
- Create: `supabase/migrations/<timestamp>_profiles.sql` (name from `npx supabase migration new profiles`)
- Modify: `supabase/tests/rls_coverage.test.sql`, `supabase/tests/rls_isolation.test.sql`, `apps/mobile/src/auth/database.types.ts` (generated), `apps/mobile/src/auth/__mocks__/supabase.ts` (add `upsert`), `apps/mobile/src/data/planApi.ts`
- Test: also `apps/mobile/src/data/__tests__/planApi.test.ts`

**Interfaces:**
- `type Profile = { displayName: string | null; birthYear: number | null; sex: 'male' | 'female' | null; weightKg: number | null; heightCm: number | null }`.
- `PlanData` gains `profile: Profile | null`, read in `loadPlanData`.
- `saveProfile(userId: string, profile: Profile): Promise<{ ok: true } | { ok: false; error: 'network' | 'failed' }>`, an upsert on `user_id`.
- `savePlan` failures gain `firstResultSaved: boolean`: true once both the result and its VDOT are stored.

The migration, for the owner to review (table approved 2026-12-14):

```sql
-- Optional runner-profile fields (spec 7.10): personal data, one row per user, owner only.
-- Checks reject impossible values; the form has tighter bounds.
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 100),
  birth_year integer check (birth_year between 1900 and 2100),
  sex text check (sex in ('male', 'female')),
  weight_kg numeric(4, 1) check (weight_kg > 0),
  height_cm integer check (height_cm between 1 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy own_rows on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.profiles from anon;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function extensions.moddatetime(updated_at);
```

- [ ] **Step 1: Write the failing tests.**
  - `rls_coverage`: `has_table('public', 'profiles')`, and a `profiles` row in the "deleting a user" block and its count. Raise `plan(9)` to `plan(10)`.
  - `rls_isolation`, with a profile row for B: A sees 0 profiles; A's insert with B's `user_id` throws `42501`; A can upsert and read their own row. Raise the plan count by 3.
  - `planApi`: `loadPlanData` maps a row to `Profile`, and gives `profile: null` without one. `saveProfile` upserts the snake_case columns; status 0 gives `network`.
  - `planApi` (Review Focus 4): the RPC failing after both inserts gives `firstResultSaved: true`; the VDOT insert failing gives `false`; a failure with `firstResult: null` gives `false`.
- [ ] **Step 2:** Run `npm run test:db` and `npm test -w apps/mobile`. Expected: the new tests FAIL.
- [ ] **Step 3:** Write the migration, apply it locally with `npx supabase migration up`, run `npm run gen:types`, then implement `planApi.ts`. Local database only; the cloud project is Plan 4.
- [ ] **Step 4:** Run all checks, `npm run test:db` and `npm run test:functions`. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat: profiles table with owner-only RLS, loaded and saved by the data layer`.

### Task 5: Goal and runner-profile steps

**Files:**
- Create: `src/data/planDraft.ts`, `src/components/{DateField,StatusView}/`, `src/screens/runner-profile/` with `runnerProfile.logic.ts`, `src/app/create-plan/profile.tsx`
- Fill in: `src/screens/create-plan/` with `useCreatePlanScreen.ts` and `createPlan.logic.ts`
- Modify: `ResultForm.tsx` (use `DateField`), `ChipGroup.tsx` (`value: T | null`; null selects nothing), `src/components/index.ts` (also export `formatDuration`, `formatDurationInput`, `toIsoDate`), `src/app/_layout.tsx` (register each new create-plan route in the signed-in guard), `vi.ts`
- Test: `__tests__/` beside each logic file, hook and screen

**Interfaces:**
- `planDraft.ts`:

```ts
export type GoalValues = { goal: Goal; raceDate: Date; goalTime: string };
export type ProfileValues = {
  km: string; longestUnit: 'km' | 'min'; longest: string;
  runsPerWeek: RunsPerWeek; longRunDay: Weekday;
  fastWorkouts: boolean | null; consistentWeeks: ConsistentWeeks | null; canRun5k: boolean | null;
  name: string; birthYear: string; sex: 'male' | 'female' | null; weightKg: string; heightCm: string;
};
export type PlanDraft = {
  goal?: GoalValues; profile?: ProfileValues;               // typed values, kept across steps
  input?: PlanInput; personal?: Profile; firstResult?: RaceResult | null; // set when the profile step is valid
};
export const getPlanDraft: () => PlanDraft;
export const patchPlanDraft: (patch: Partial<PlanDraft>) => void;
export const clearPlanDraft: () => void;
```

- Both hooks start their state from the draft (else the D5c defaults; personal fields from `data.profile`) and patch the draft on every edit.
- `createPlan.logic.ts`: `readGoal(v: GoalValues, today: IsoDate): { ok: true; goalTimeS: number } | { ok: false; errors: { raceDate?: 'raceTooSoon' | 'raceTooFar'; goalTime?: 'durationInvalid' | 'goalTimeOutOfRange' } }`, using `parseDuration` and `validateGoal`.
- `runnerProfile.logic.ts`:
  - `readProfile(v: ProfileValues, goal: GoalValues, vdot: number, today: IsoDate): { ok: true; input: PlanInput; personal: Profile } | { ok: false; errors: ProfileErrors; blocks: string[] }`. `ProfileErrors` maps a `ProfileValues` key to an error code; `blocks` holds form-level codes.
  - Order: required answers and number syntax → `validateLongestRunDraft` → `completeLongestRun` → `validatePlanInput` → `checkMinimums(input, null).block`. `validateLongestRunDraft` throws when both km and minutes are missing, so check syntax first.
  - `parseKm` returns **metres**; divide by 1000.
  - `longestRunOutOfRange` and `longestRunMin` go to `longest`, `kmOutOfRange` to `km`, `cannotRun5k` to `canRun5k`. Codes with no field here (the date rolled past midnight) and the minimum blocks go to `blocks`.
  - `formatMinutes(min: number): string`: `45` → `45 phút`, `150` → `2 giờ 30 phút`, `120` → `2 giờ`.
- VDOT: `data.vdot`, else the pending result's `vdotFromResult` rounded to 1 decimal, else the D4h notice with "Về Pace" in place of the goal form. `firstResult` is the pending result only when `data.vdot` is null.
- `StatusView` props: `{ status: 'loading' | 'error'; onRetry: () => void }`. The goal step shows it until `usePlanData()` is ready.
- Routing: goal "Tiếp tục" pushes `/create-plan/profile`. Profile "Tiếp tục" patches `input`, `personal` and `firstResult`, then pushes `/create-plan/plans` for FM or `/create-plan/generating` for HM. The profile route without `draft.goal` replaces to `/create-plan`.

**Copy:**

| Field | Label and options |
| --- | --- |
| Goal step | "Mục tiêu" HM / FM · "Ngày thi đấu" · "Thời gian mục tiêu" |
| km | "Km mỗi tuần, trung bình 6 tuần qua" |
| longest | "Lần chạy dài nhất trong 6 tuần qua", chips Km / Phút; from 60 minutes the hint shows `formatMinutes` |
| runs, day | "Số buổi mỗi tuần" 3–6 · "Ngày chạy dài" T2…T7, CN |
| fast workouts (FM) | "6 tuần qua có tập bài tốc độ không?" Có / Không |
| consistent | "Bạn đã chạy đều được bao lâu?" Dưới 4 tuần / 4–5 tuần / Từ 6 tuần |
| 5K | "Bạn chạy được 5 km không nghỉ không?" Có / Không |
| optional section | "Thông tin thêm (không bắt buộc)": Tên, Năm sinh, Giới tính, Cân nặng (kg), Chiều cao (cm) |

| Code | Text |
| --- | --- |
| required | no text: the button stays disabled until answered (owner 2026-12-16) |
| raceTooSoon / raceTooFar | "Ngày thi đấu phải cách hôm nay ít nhất 12 tuần" / "…nhiều nhất 26 tuần" |
| goalTimeOutOfRange | "Thời gian chưa hợp lý. Gõ cả giờ, ví dụ 43000 thành 4:30:00" |
| kmOutOfRange | "Nhập từ {{min}} đến {{max}} km" |
| longest, km / minutes | "Nhập từ {{min}} đến {{max}} km, không quá số km mỗi tuần" / "Nhập từ {{min}} đến {{max}} phút. Quãng đường ước tính không được quá số km mỗi tuần" |
| cannotRun5k | "Giáo án cần bạn chạy được 5 km không nghỉ. Hãy tập đến mức này trước nhé." |
| hmKmTooLow / fmKmTooLow | "Giáo án cần ít nhất {{km}} km mỗi tuần", from `hmBlockKm(vdot)` / `MINIMUMS.FM.blockKm` |
| hmLongRunTooShort | "Lần chạy dài nhất còn ngắn. Hãy tăng dần trước khi bắt đầu giáo án." |

All bounds in the texts come from core constants (`PLAN_WEEKS`, `PLAN_INPUT_LIMITS`), passed as parameters.

- [ ] **Step 1: Write the failing tests.**
  - Goal screen: race date 83 or 183 days out shows the date error and pushes nothing. Typing `430` shows the goal-time text (Review Focus 1). A valid goal pushes `/create-plan/profile`. No VDOT and no pending result shows "Về Pace".
  - `readProfile`: 40 km/week with longest 45 km gives the error on `longest`; 20 km/week with 300 minutes gives it on `longest` too (Review Focus 5). HM at 8 km/week with longest 5 km gives `hmKmTooLow` in `blocks`. `canRun5k: false` gives `cannotRun5k`. Empty optional fields give a `Profile` of nulls; weight `62,5` gives 62.5; birth year 1800 gives an error.
  - `formatMinutes` gives the three strings above.
  - Profile screen: the fast-workout question shows for FM only. A valid FM form pushes `/create-plan/plans`, a valid HM form `/create-plan/generating`. Fill, unmount, render again: every value is still there (Review Focus 3).
  - The existing ResultForm tests still pass after `DateField` is taken out.
- [ ] **Step 2:** Run `npm test -w apps/mobile`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks and the pre-delivery checklist, including the keyboard open on the lowest field. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(mobile): goal and runner-profile steps of create-plan`.

### Task 6: FM plan choice

**Files:** Create `src/screens/plan-choice/` (`PlanChoiceScreen.tsx`, `usePlanChoiceScreen.ts`, styles, `planChoice.logic.ts`, `components/PlanOption/`, `__tests__/`) and `src/app/create-plan/plans.tsx`. Modify `vi.ts` and `_layout.tsx`.

**Interfaces:**
- Consumes `draft.input` (Task 5) and `suggestFmPlan`. Run it once, in a `useState` initialiser: it builds up to 7 plans (at most 17 ms on the Mac; check it on the simulator).
- `planOptions(s: FmSuggestion, input: PlanInput, t): { id: FmPlanId; name: string; description: string; reasons: string[]; suggested: boolean; notMain: string | null }[]`, with the suggested plan first and the rest in `offered` order. Hidden plans are not shown.
- The suggested plan starts selected, unless `draft.input.fmPlan` is still offered. "Tiếp tục" patches `input: { ...input, fmPlan: id }` and pushes `/create-plan/generating`.
- `PlanOption` is a card with `accessibilityRole="radio"` and its checked state. The suggested one has the tag "Gợi ý cho bạn" and its reasons. Every other one shows its `notMain` line in the `warning` tone (D5h).
- Without `draft.input`, or with HM, the route replaces to `/create-plan`.

**Copy:**

| Plan | Name | Description |
| --- | --- | --- |
| basic | Cơ bản | Tập theo phút, giai đoạn đầu xen kẽ chạy và đi bộ. Hợp với người mới hoặc vừa quay lại tập. |
| 2Q | Hai buổi chính mỗi tuần | Mỗi tuần hai buổi chất lượng, các ngày còn lại chạy nhẹ. |
| cycle4 | Chu kỳ 4 tuần | Ba tuần có buổi chất lượng, rồi một tuần chỉ chạy nhẹ. |
| cycle5 | Chu kỳ 5 tuần | Xen kẽ chạy dài, pace marathon, ngưỡng và tốc độ. Có hai ngày nặng liền nhau. |
| final18 | 18 tuần cuối, theo km | Cho người chạy rất nhiều. Các buổi tính theo km. |
| final18Time | 18 tuần cuối, theo thời gian | Cho người chạy rất nhiều. Các buổi tính theo phút. |
| final12 | 12 tuần cuối | Hai buổi chất lượng dài mỗi tuần. Cho người đã có nền tốt. |

| Reason | Text |
| --- | --- |
| newRunner | 6 tuần qua chưa tập bài tốc độ |
| lowVolume, highVolume | Đang chạy {{km}} km mỗi tuần |
| longRunTwoHours | Đã có buổi chạy dài {{duration}} (from `longestRunMin`, with `formatMinutes`) |
| longWindow, shortWindow | Còn {{weeks}} tuần đến ngày đua |
| consistent | Đã chạy đều nhiều tuần |
| fiveRuns | Chạy {{runs}} buổi mỗi tuần |
| fallback | Phù hợp với nhiều mức nền |

`notMain` for a plan that is not the suggested one, first match:

| When | Text |
| --- | --- |
| `pickedBy` is `noFast` | 6 tuần qua bạn chưa tập bài tốc độ, giáo án này có thể nặng. |
| `pickedBy` is `lowKm` | Bạn đang chạy {{km}} km mỗi tuần, giáo án này có thể nặng. |
| `pickedBy` is `fallback` | Bạn chưa chạy đều đủ lâu, nên giáo án Cơ bản được ưu tiên. |
| the plan is `basic` | Với nền tập hiện tại, "{{plan}}" được ưu tiên. |
| `final18Time`, with `final18` suggested | Cùng khung với gợi ý chính, nhưng tính theo phút. |
| `pickedBy` is `final18` | Với {{km}} km mỗi tuần, "{{plan}}" được ưu tiên. |
| `longWindow`, `shortWindow` | Còn {{weeks}} tuần đến ngày đua, "{{plan}}" được ưu tiên. |

`{{plan}}` is the name of the suggested plan.

- [ ] **Step 1: Write the failing tests**, with the real core:
  - 80 km/week, 6 runs, consistent `6+`, fast workouts, 18 weeks: "Hai buổi chính mỗi tuần" is first, tagged and checked; Cơ bản, Chu kỳ 4 tuần and Chu kỳ 5 tuần also show; "12 tuần cuối" does not.
  - In that case Cơ bản and Chu kỳ 4 tuần each name the suggested plan in their line. With `fastWorkouts6w: false`, Cơ bản is suggested and the others show the `noFast` line.
  - Picking "Cơ bản" and continuing stores `fmPlan: 'basic'` and pushes the generating route.
  - Every `FmPlanId` and every `SuggestReason` has a text: build both maps as `Record<…>` so typecheck fails when one is missing.
  - Without a draft the screen replaces to `/create-plan`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks and the pre-delivery checklist. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(mobile): FM plan choice with the suggested plan and its reasons`.

### Task 7: Generating and review

**Files:** Create `src/screens/plan-generating/` (with `generating.logic.ts`), `src/screens/plan-review/` (with `planReview.logic.ts`, `components/Checkbox/`) and `src/app/create-plan/{generating,review}.tsx`. Modify `planDraft.ts`, `vi.ts` and `_layout.tsx`.

**Interfaces:**
- `PlanDraft` gains `checked?: { plan: Plan; goal: ReturnType<typeof goalCheck>; minimums: MinimumCheck }`.
- `generating.logic.ts`: `GENERATING_STEP_MS = 1000`; `GENERATING_STEPS = ['vdot', 'phases', 'volume', 'sessions', 'safety'] as const`; `checkPlan(input: PlanInput)` returns that `checked` value from `generatePlan`, `goalCheck(input, n)` and `checkMinimums(input, plan)`, with `n` = the number of plan weeks with `index > 0`.
- Generating screen: runs `checkPlan` once on mount and reveals one step per second (spinner while current, check when done). After the 5th step it calls `router.replace('/create-plan/review')`. Timers are cleared on unmount. With Reduce Motion the spinner does not animate. It announces the start and the end. Without `draft.input` it replaces to `/create-plan`.
- Step copy: "Tính pace 5 vùng từ VDOT {{vdot}}" · "Chia {{weeks}} tuần theo khung giáo án" · "Xếp khối lượng từng tuần" · "Sắp các buổi tập" · "Kiểm tra mục tiêu và mức an toàn". The old "tăng tối đa 10%" is gone: core has no 10% rule.
- New in core (`plan/dates.ts`, tests first): `weekSessionsKm(week: Week): number`, the km of its sessions without the race, as `floorTo(sum, 1)` (a plain `Math.floor` turns a float sum of 45.9999… into 45).
- Review shows the plan name (FM), the goal label, one line per warning, the summary "{{weeks}} tuần · đỉnh {{peakKm}} km/tuần · chạy dài nhất {{longKm}} km" and the disclaimer checkbox. `{{peakKm}}` is the largest `weekSessionsKm` of the plan's weeks, not `plan.peakKm` (D5k); `{{longKm}}` is the longest session without the race, not `plan.maxLongRunKm`, which counts `long` sessions only. Without `draft.checked` it replaces to `/create-plan`.
- "Tạo giáo án" is enabled once ticked and disabled while saving. The order is fixed:
  1. `saveProfile`, when any personal field is filled or `data.profile` exists. On failure: show the error and stop.
  2. `savePlan` with `draft.firstResult`. On failure with `firstResultSaved`: set `draft.firstResult` to null, call `reload()`, show the error.
  3. On success: `setPendingResult(null)`, `clearPlanDraft()`, `await reload()`, then `if (router.canDismiss()) router.dismissAll(); router.replace('/today')`, so swiping back cannot reopen the form.
- "Sửa thông tin" calls `router.dismissTo('/create-plan')`. The values are in the draft.

**Copy:**

| Code | Text |
| --- | --- |
| conservative | Mục tiêu an toàn, có thể còn thấp |
| achievable | Mục tiêu khả thi |
| ambitious | Mục tiêu tham vọng |
| unrealistic | Mục tiêu khó đạt. Gợi ý: {{time}} (`formatDuration(Math.round(suggestedTimeS))`) |
| finishGoal | Nên đặt mục tiêu hoàn thành, chưa phải thành tích. |
| fmOverPredicts | VDOT từ cự ly ngắn thường đoán marathon nhanh hơn thực tế. |
| lowKm | Số km mỗi tuần hiện tại còn thấp so với cự ly này. |
| lowPeak | Tuần cao nhất của giáo án còn ít km so với cự ly này. |
| shortLongRun | Các buổi "Chạy dài" còn ngắn so với cự ly này. (the rule looks at `long` sessions only, so the text names them) |
| threeRuns | 3 buổi mỗi tuần là ít cho marathon. |
| hmFewRuns | Sách khuyên từ 5 buổi mỗi tuần. |
| hmNoPhaseI | Giáo án này bỏ qua giai đoạn xây nền. Hãy chạy nhẹ nếu thấy quá sức. |
| mOverCap | Có buổi chạy pace marathon dài hơn mức thường khuyên. |
| saveFailed / saveNetwork | Không lưu được giáo án. Thử lại nhé. / Không có kết nối mạng. Kiểm tra mạng rồi thử lại. |
| disclaimer | Tôi hiểu giáo án chỉ mang tính tham khảo, dựa trên phương pháp Jack Daniels, không thay lời khuyên y tế. Tôi tự chịu trách nhiệm khi tập luyện. |

- [ ] **Step 1: Write the failing tests** (fake timers for generating):
  - At 4999 ms: no navigation, 4 steps done. At 5000 ms: replaces to review. Unmounting at 2000 ms leaves no timer.
  - The VDOT and the week count in the steps are the draft's real values.
  - Review of an HM plan with 3 runs at 60 km/week: the peak shown is the largest week of sessions, not `plan.peakKm`.
  - Review: the button is disabled until ticked. An unrealistic goal shows the suggested time. An FM Basic plan shows its name.
  - Save succeeds: `saveProfile` runs before `savePlan`, then `/today` shows and `router.canGoBack()` is false (routes test with `renderRouter`).
  - All personal fields empty and no stored profile: `saveProfile` is not called.
  - The RPC fails with `firstResultSaved: true` and the reload fails too: the second tap calls `savePlan` with `firstResult: null` (Review Focus 4).
  - A double tap on "Tạo giáo án" calls `savePlan` once.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks and the checklist. On the simulator, with the local database: create one HM and one FM plan, then create a second plan and check that the first is archived. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(mobile): generating steps and plan review with the disclaimer`.

### Task 8: SessionCard and Today

**Files:** Create `src/hooks/useToday.ts`, `src/components/SessionCard/` (with `sessionCard.logic.ts`) and their tests. Fill in `src/screens/today/` (`useTodayScreen.ts`, `today.logic.ts`, `__tests__/`). Modify `vi.ts`.

**Interfaces:**
- `useToday(): IsoDate`, the local date, read again when `AppState` becomes `active`.
- `groupSteps(steps: Step[]): { times: number; steps: Step[] }[]`: at each position take the shortest block of at least 2 steps that repeats right after itself, with all its repeats; otherwise one step with `times: 1`. An HM R session can hold more than 30 steps as repeated 200/200/400 sets.
- `sessionLines(session: Session, paces: ZonePaces, t): SessionLine[]` with `type SessionLine = { zone: StepZone; text: string; pace: string | null; times?: number }`; `times` is set on the first line of a repeated block and shown as "Lặp lại {{times}} lượt".
- Text rules, first match:

| Step | Text |
| --- | --- |
| `race` | `formatOneDecimal(km)` + " km", so 21,1 km and 42,2 km; pace null |
| `durationS` | "20 phút" for whole minutes, "4:47" otherwise, "20 giây" under 60 s. The book's minutes win over the derived distance |
| `distanceM`, with `repeat` or under 1000 m | "400 m" |
| other `distanceM` | `formatKm` + " km" |
| `repeat` > 1 | "5 × " before the text |
| `recoveryM` / `recoveryS` | ", chạy nhẹ 400 m" for a distance. For a time: zone E "đi bộ", zone I "chạy nhẹ", others "nghỉ". Left out after the last step of a session |

- Pace: E is `formatMinSec(E.fast)–formatPace(E.slow)`, M/T/I/R `formatPace`, `W` and `race` null. `W` shows "Đi bộ" and no ZoneBadge.
- `SessionCard` props: `{ title: string; date: string; km: string; tags: string[]; lines: SessionLine[] }`. Tags: "Tuỳ chọn" for `optional`, "Có thể thay bằng một cuộc đua" for `raceSlot`. Km is `sessionKm`, one decimal.
- `mainZones(session: Session): ('M' | 'T' | 'I' | 'R')[]`: the fast zones of a `quality` or `long` session in step order, each once. Strides (an R step without `distanceM`) do not count. Other kinds give `[]`.
- `barZone(session: Session): Zone | null`: the main zone with the most km (core `zoneKm`; the first one on a tie), E when there is none, null for a race.
- `sessionTitle(session: Session, t): string`, used by Today, Plan and session detail:
  - easy "Chạy nhẹ", test "Chạy test", race "Ngày thi đấu";
  - quality with one zone: "Pace marathon (M)", "Ngưỡng (T)", "Interval (I)", "Tốc độ (R)"; with more: "T + R";
  - long "Chạy dài", or "Chạy dài (M + T)" when it holds fast zones.
- `todayView(plan: Plan | null, today: IsoDate): { kind: 'noPlan' } | { kind: 'session'; session: Session; week: Week } | { kind: 'rest'; next: Session } | { kind: 'finished' }`.
- The Today screen has a `StatusView` while loading or on error. It uses paces from `week.vdot ?? data.vdot`. It shows the note "Trên 28°C, chạy theo cảm giác, không theo pace.". `noPlan` and `finished` show a "Tạo giáo án" button.

- [ ] **Step 1: Write the failing tests.**

```ts
const p = pacesForVdot(50);
const lines = (steps: Step[]) => sessionLines({ date: '2027-01-04', kind: 'quality', steps }, p, t);
expect(lines([{ zone: 'I', distanceM: 1000, repeat: 5, recoveryS: 180 }])[0]?.text).toBe('5 × 1000 m, chạy nhẹ 3 phút');
expect(lines([{ zone: 'R', distanceM: 400, repeat: 4, recoveryM: 400 }])[0]?.text).toBe('4 × 400 m, chạy nhẹ 400 m');
expect(lines([{ zone: 'T', durationS: 1200, distanceM: 4700 }])[0]?.text).toBe('20 phút');
expect(lines([{ zone: 'R', durationS: 20, repeat: 6 }])[0]?.text).toBe('6 × 20 giây');
expect(lines([{ zone: 'E', distanceM: 8500 }])[0]).toMatchObject({ text: '8,5 km', pace: `${formatMinSec(p.E.fast)}–${formatPace(p.E.slow)}` });
expect(lines([{ zone: 'W', durationS: 300, distanceM: 500 }])[0]).toMatchObject({ text: '5 phút', pace: null });
expect(lines([{ zone: 'race', distanceM: 21097.5 }])[0]).toMatchObject({ text: '21,1 km', pace: null });
```

  - `sessionTitle` and `barZone`: T + 200 m reps gives "T + R" and `T`; a long run with M and T gives "Chạy dài (M + T)" and `M`; an easy run with strides gives "Chạy nhẹ" and `E`; a race gives a null bar.
  - `groupSteps`: warm-up + 3 × (R 200s, E, R 400, E) + cool-down gives `times` 1, 3, 1. Every plan session of one HM and one FM input gives back the same steps when ungrouped.
  - `todayView`: a session date; a rest day with the next session; the day after the race; a null plan.
  - Today screen: a 2Q plan in its first 6 weeks shows paces at VDOT − 2, not at the current VDOT.
  - Today screen (Review Focus 2): move the system time to the next day and send `AppState` `active`: the next day's session shows.
  - A failed load shows "Thử lại", and tapping it reloads.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks and the pre-delivery checklist. VoiceOver reads each line as one phrase. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(mobile): Today screen and shared SessionCard`.

### Task 9: Plan screen and session detail

**Files:** Fill in `src/screens/plan/` (`usePlanScreen.ts`, `plan.logic.ts`, `components/{WeekCard,DayRow}/`, `__tests__/`). Create `src/screens/session/` and `src/app/session/[date].tsx`. Modify `vi.ts`, `_layout.tsx`, `docs/spec.md` (section 6: D5a, D5j) and the roadmap.

**Layout (D5j):**

```
Giáo án
Marathon · Hai buổi chính mỗi tuần
Ngày đua 20/04/2027 · Mục tiêu 4:00:00
18 tuần · cao nhất 65 km/tuần

┌ 15/12 – 21/12  [TUẦN 1] ─────┐   current week: outlined
│ Tổng: 42 km                  │
│ T3 (15) ▌ Chạy nhẹ     8 km  │   today: date in a circle
│ T4  16  ▌ Ngưỡng (T)  10 km  │
│ T5  17    Nghỉ               │
│ …                            │
└──────────────────────────────┘
```

**Interfaces:**
- Consumes `sessionTitle`, `barZone` and `SessionCard` (Task 8), the plan names (Task 6), `useToday`.
- `planWeeks(plan: Plan, today: IsoDate, t): PlanWeekView[]` with

```ts
type PlanDayView = { date: IsoDate; weekday: string; day: string; isToday: boolean;
  session: { title: string; km: string; zone: Zone | null } | null }; // null = rest day
type PlanWeekView = { index: number; title: string; range: string; km: string | null;
  tags: string[]; isCurrent: boolean; days: PlanDayView[] };
```

  - `title` "Tuần 3" (week 0: "Tuần 0"), no phase name (D5i); `range` "15/12 – 21/12"; `weekday` "T2"…"T7", "CN".
  - `days` holds every day from `week.start` for `week.days` days, in date order.
  - `km` "42 km" from `weekSessionsKm` (Task 7, D5k), or null when the week has no session. A row's km has at most one decimal ("16,5 km", "8 km"), so the rows can add up to a little more than the total. With no session the card shows "Không có buổi chạy" in place of the total (D5d).
  - `tags`: recovery "Tuần hồi phục", taper "Giảm tải".
- `DayRow`: a day with a session is a button (pressed state, ≥ 44 pt) read as one phrase, e.g. "Thứ Tư 16 tháng 12, Ngưỡng (T), 10 km"; a rest day shows "Nghỉ" and cannot be tapped. The bar uses the zone tokens; a race has a bar in the text color. The current-week outline and the today circle use the lime accent.
- The current week is scrolled into view once, through a ref and an `onLayout` handler owned by the hook.
- Tapping a session pushes `/session/<date>`. That screen shows one `SessionCard` with paces from its week's VDOT, or "Không có buổi tập ngày này", and a pinned "Đóng" button that goes back.
- With no plan: "Chưa có giáo án" and "Tạo giáo án". While loading or on error: `StatusView`.
- No drag-to-reschedule, no "Add", no completion %, no chart (3b or backlog).

- [ ] **Step 1: Write the failing tests.**
  - `planWeeks` on an HM plan with a Saturday race: each range ends on a Saturday, and the last one ends on race day.
  - On an FM plan: the last week has 8 days, the race last.
  - Every plan session appears exactly once, and every other day is a rest day.
  - The week total is the sum of its sessions' km without the race, rounded down to a whole km; the summary's "cao nhất" is the largest of these totals.
  - On an FM 2Q plan at 20 km/week, longest 5 km, VDOT 70, 12 weeks and 5 runs: the weeks with no session have `km: null` and 7 rest days, and the screen shows "Không có buổi chạy".
  - `isCurrent` marks one week and `isToday` one day, also on a rest day; after race day neither marks any.
  - Plan screen: every week is listed; tapping a session pushes its route; tapping a rest day pushes nothing.
  - Session screen: a 2Q session in week 1 shows paces at VDOT − 2; an unknown date shows the empty message.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Update spec 6 and the roadmap row.
- [ ] **Step 4:** Run all checks and the pre-delivery checklist. On the simulator, compare with the Runna screenshots and check that a 26-week plan scrolls smoothly. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(mobile): Plan screen by week and session detail`.

---

## Done for Plan 3a

- Signed out, a runner computes paces, taps "Tạo giáo án", signs in, enters goal and profile, picks an FM plan when needed, reviews and creates it. They then see Today and the Plan with the right paces for each week.
- Checked on the simulator for one HM and one FM plan. All checks pass, and each new screen passed the pre-delivery checklist.

**Left for 3b**
- Logging, VDOT updates, Pace history and "Enter new result", completion %, the weekly km chart on the Plan screen, the 5K time-trial guide.
- Profile screen with sign out and delete account. Sign-out already clears the plan draft, the pending result and the loaded plan data (`PlanDataProvider`, 2026-12-16).
- After a VDOT update, weeks with their own VDOT must move by the same amount (`week.vdot − input.vdot + new VDOT`, spec 7.5).

Apple sign-in stays Plan 2b Task 6.
