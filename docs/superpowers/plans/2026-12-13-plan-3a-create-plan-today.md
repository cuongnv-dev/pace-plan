# PacePlan Plan 3a: Create Plan, Tabs, Today and Plan Screens Implementation Plan

**Status (2026-12-14):** Tasks 1–2 done (PR #26, #27). Tasks 3–6 are on hold: the book design (`../specs/2026-12-14-daniels-book-alignment-design.md`, 5.6–5.7) adds a runner-profile step, a `profiles` table, FM plan choice, 12–26 weeks and drops the mid-plan test. They are rewritten after Plan 2e and need the owner's OK again.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in runner creates a plan from the result they entered on the Pace screen. They then see their plan by week and today's session with target paces, behind bottom tabs.

**Architecture:**
- **Navigation:** expo-router `Stack.Protected` routes.
  - Signed out, the app is the Pace calculator plus sign-in.
  - Signed in, it has `NativeTabs` (Today, Plan, Pace) plus the create-plan and session screens.
- **Data:** `apps/mobile/src/data/` holds:
  - pure row mapping (`planRows.logic.ts`);
  - the Supabase calls (`planApi.ts`);
  - one `PlanDataProvider` that loads the current VDOT and the active plan once and reloads after a create. No new dependency.
- **Logic:** all training logic comes from `@paceplan/core`. The app only formats it.

**Tech Stack:** Expo SDK 58, expo-router 58 (`Stack.Protected`, `expo-router/unstable-native-tabs`, `expo-router/testing-library`), `@expo/ui` DatePicker (as in ResultForm), Unistyles 3, i18next, `@supabase/supabase-js`, jest-expo + RNTL.

**Spec:** `docs/spec.md` 5 (M1 steps 2–4), 6 (Today, Plan), 7.2, 7.3, 7.4, 7.10, 10. Roadmap: `docs/superpowers/plans/2026-12-11-pace-plan-roadmap-and-foundation.md` (Plan 3, split into 3a/3b on 2026-12-13).

## Decision D4 (needs the owner's approval before Task 1)

| # | Decision | Why |
| --- | --- | --- |
| a | Plan 3 is split (owner 2026-12-13). **3a** (this plan): tabs, the create-plan flow, read-only Today and Plan. **3b:** logging (7.6), VDOT updates (7.5), Pace history and "Enter new result", Profile (sign out, delete account with a confirm screen), week completion %, the Today log button, and the 5K time-trial guide for a stale result. | Each plan ships working software and gets its own review. |
| b | Routes: `Stack.Protected guard={!session}` holds `index` (Pace) and `sign-in`. `Stack.Protected guard={!!session}` holds `(tabs)` (`today`, `plan`, `pace`), `create-plan` and `session/[date]`. Signed in, the app opens on Today. | Spec 10: tabs only after sign-in or plan creation. Creating a plan needs sign-in, so the guard is the session. |
| c | The Pace result travels in `src/data/pendingResult.ts`, a module-level holder: `setPendingResult(r: RaceResult \| null)`, `getPendingResult(): RaceResult \| null`. It is cleared after a plan is created. It does not survive an app restart. | Spec 5 step 2: the result carries into the plan flow across the sign-in redirect. Route params are lost when the guard swaps the stack. |
| d | First VDOT (owner 2026-12-13): with no `vdot_history` row, creating a plan first saves the pending result to `results` (`source 'pace'`), then its VDOT, rounded to 1 decimal, to `vdot_history`, then calls `create_plan`. The plan input uses that rounded VDOT. Rule 7.5 does not apply to the first VDOT. | The DB keeps `numeric(4,1)`, so plan, Today and DB use the same number. |
| e | With a `vdot_history` row, create-plan uses the current VDOT (the latest `applied_at`) and ignores a pending result. 3b adds the 7.5 update. | 7.5 rules belong to 3b. |
| f | Paces of a logged session come from the VDOT in force when it was logged (the latest `applied_at` ≤ the log's `created_at`). No schema change (owner 2026-12-13). Used in 3b. | Spec 7.5: only sessions not yet done get new paces. |
| g | The writes are not atomic: result, then VDOT, then RPC. If the RPC fails, the user retries. The retry finds the VDOT already saved, so it calls only the RPC and adds no second result. | `create_plan` is the only write that must be atomic (D3f). Results and VDOT are true facts even without a plan. |
| h | Signed in with neither a pending result nor a VDOT, create-plan shows a notice and a button to the Pace tab. | The plan needs a VDOT (spec 7.4). |
| i | Book gate (owner 2026-12-13): the ⚠ numbers in spec 15 are checked in the book before TestFlight (Plan 4). This plan can merge before that check. | Spec 15. |
| k | The flow is form → generating screen → review screen (owner 2026-12-13).
- **Form:** input errors and minimum blocks show at once on the form.
- **Generating screen:** shows the real core steps for about 5 s.
- **Review screen:** shows the goal label, warnings, summary and disclaimer, then "Tạo giáo án" saves.
- Back from review returns to the form with the values kept. | An instant plan feels unresearched (owner). The runner still sees warnings and can change the goal before anything is saved (spec 7.4). |
| l | The generating screen is honest: each line names a step core really runs, and the plan is computed when the screen opens. It shows 5 steps, one every 1000 ms (`GENERATING_STEP_MS`, a UI timing in `generating.logic.ts`, not a training rule), and opens review after the last step. Back cancels with nothing saved. With Reduce Motion on, steps change without the spinner animation. | The runner sees what the app does, not a fake progress bar. |
| j | Form defaults: HM, race date today + 84 days (12 weeks), 4 runs/week, long run on Sunday. "Có thể chạy 5K không nghỉ" starts unset and must be answered. The disclaimer starts unticked, every time (spec 7.10). | Plain defaults. The safety answers are never pre-filled. |

## Global Constraints

- iPhone only, km only, dark only. Every string lives in `apps/mobile/src/i18n/vi.ts`. Zone letters stay `E/M/T/I/R`. Pace is written `5:12/km`. Dates use the runner's local calendar day (`toIsoDate`).
- The app never computes paces or training rules itself. It calls `generatePlan`, `validatePlanInput`, `checkMinimums`, `goalCheck`, `planCalendar` and `pacesForVdot` from `@paceplan/core`.
- No schema or RLS change. Plans and sessions are written only through `create_plan`; the client has no write grant on them. Results and VDOT history are written directly (RLS).
- Disclaimer: a required checkbox every time a plan is created. The server stamps the time (spec 7.10). The app says "dựa trên phương pháp Jack Daniels", never "VDOT" as branding.
- UI rules: CLAUDE.md "UI code structure" and `docs/design-system/pace-plan/UI-RULES.md`. Action buttons are pinned at the bottom, outside the scroll view. Every new screen passes the `ui-ux-pro-max` pre-delivery checklist (spec 10).
- No new npm dependency without asking the owner.
- Before a task is done: `npm test`, `npm run typecheck`, `npm run lint`, `npm run test:db` and `npm run test:functions` pass. Never disable a test or lint rule.
- Do not commit without the owner's review.

## Review Focus

1. **Race date outside 56–140 days, or an impossible goal time.** The form shows the error next to its field, does not open the generating screen, and never calls the RPC. → Task 3 test.
2. **Blocked minimums** (HM at 8 km/week, FM 10 weeks out at 30 km/week). The block reason shows on the form, and the generating screen never opens. → Task 3 test.
3. **The RPC fails after the first result was saved.** An error shows. A retry calls the RPC again without a second `results` insert. → Task 2 and Task 4 tests.
4. **Today on a rest day, before the first session, and after race day.** A clear message shows, with the next session date when there is one. No crash. → Task 5 test.
5. **A signed-out deep link to `/today` or `/create-plan`.** It lands on the Pace calculator. → Task 1 test.

---

## File structure

```
apps/mobile/src/
  app/_layout.tsx                      # Stack.Protected (D4b)
  app/(tabs)/_layout.tsx               # NativeTabs: today, plan, pace
  app/(tabs)/{today,plan,pace}.tsx     # re-export screens
  app/create-plan/{index,generating,review}.tsx, app/session/[date].tsx
  data/pendingResult.ts                # D4c
  data/planDraft.ts                    # form → generating → review hand-off
  data/planRows.logic.ts               # Plan <-> DB rows, pure
  data/planApi.ts                      # loadPlanData, savePlan
  data/PlanDataProvider.tsx            # usePlanData()
  components/SessionCard/              # shared: Today, session detail, 3b log
  screens/create-plan/                 # form: screen, hook, styles, createPlan.logic.ts
  screens/plan-generating/             # D4k/l: steps screen, generating.logic.ts
  screens/plan-review/                 # D4k: goal label, warnings, disclaimer, save
  screens/today/                       # screen, hook, styles, today.logic.ts
  screens/plan/                        # screen, hook, styles, plan.logic.ts
  screens/session/                     # session detail (one SessionCard)
```

---

### Task 1: Protected routes, tabs and the result hand-off

**Files:**
- Modify `src/app/_layout.tsx`.
- Create `src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/{today,plan,pace}.tsx` and `src/app/create-plan/index.tsx`. Today, Plan and create-plan render a one-line placeholder screen until Tasks 3–6.
- Create `src/data/pendingResult.ts`.
- Modify `src/screens/pace/usePaceScreen.ts` and `src/screens/sign-in/useSignInScreen.ts`.
- Tests: `src/app/__tests__/routes.test.tsx`, plus the existing Pace and sign-in screen tests.

**Interfaces:**
- Produces `setPendingResult`/`getPendingResult` (D4c) and the hrefs `/today`, `/plan`, `/pace`, `/create-plan`, `/session/[date]`.
- Pace "Tạo giáo án" calls `setPendingResult(result)`. Then it goes to `router.push('/sign-in')` when signed out, or `router.push('/create-plan')` when signed in.
- After sign-in succeeds, the screen calls `router.replace(getPendingResult() ? '/create-plan' : '/today')`. Cancel and "Để sau" keep today's behaviour.
- Tabs use NativeTabs with SF Symbols. The labels are `t('tabs.today')` = "Hôm nay", `t('tabs.plan')` = "Giáo án" and `t('tabs.pace')` = "Pace".

- [ ] **Step 1: Write the failing tests.**
  - `routes.test.tsx` uses `renderRouter` from `expo-router/testing-library` with the real `src/app` routes and the supabase mock:
    - signed out, `/today` and `/create-plan` both show the Pace title (Review Focus 5);
    - signed in, `/` shows the three tab labels.
  - Pace test: with a result and a session, "Tạo giáo án" stores the result and pushes `/create-plan`.
  - Sign-in test: with a pending result, success replaces to `/create-plan`; without one, it replaces to `/today`.
- [ ] **Step 2:** Run `npm test -w apps/mobile`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. Regenerate the typed routes by briefly running `npx expo start` in `apps/mobile`.
- [ ] **Step 4:** Run all checks. Expected: PASS. Check on the simulator that the signed-out app shows no tab bar and the signed-in app shows 3 tabs.
- [ ] **Step 5: Commit** `feat(mobile): protected routes, tabs after sign-in, Pace result carried into create-plan`.

### Task 2: Plan data layer

**Files:** Create `src/data/{planRows.logic.ts,planApi.ts,PlanDataProvider.tsx}` with tests in `src/data/__tests__/`. Extend `src/auth/__mocks__/supabase.ts` with `from` and `rpc`. Wrap the signed-in stack in `PlanDataProvider` in `src/app/_layout.tsx`.

**Interfaces:**
- `toPlanRows(plan: Plan): { p_weeks: Omit<Week, 'sessions'>[]; p_sessions: { week_index: number; session_date: IsoDate; kind: SessionKind; steps: Step[] }[]; p_peak_km: number; p_max_long_run_km: number }`.
- `fromPlanRows(plan: { input: PlanInput; weeks: Omit<Week, 'sessions'>[]; peak_km: number; max_long_run_km: number }, sessions: { week_index: number; session_date: string; kind: string; steps: Step[] }[]): Plan`. It groups sessions into their week and sorts them by date.
- `type PlanData = { vdot: number | null; active: { id: number; input: PlanInput; plan: Plan } | null }`.
- `loadPlanData(): Promise<{ ok: true; data: PlanData } | { ok: false; error: 'network' | 'failed' }>`. It reads the latest `vdot_history` row (`order('applied_at', { ascending: false }).limit(1)`), the `status = 'active'` plan and that plan's sessions.
- `savePlan(args: { input: PlanInput; plan: Plan; firstResult: RaceResult | null }): Promise<{ ok: true; planId: number } | { ok: false; error: 'network' | 'failed' }>`:
  - with `firstResult`, it inserts `results` (`source: 'pace'`, `.select('id').single()`), then `vdot_history` (`vdot: input.vdot`, `result_id`);
  - then it calls `rpc('create_plan', { p_input: input, ...toPlanRows(plan), p_disclaimer_accepted: true })`.
- Errors map as in `auth.ts`: a fetch error is `network`, anything else is `failed`.
- `PlanDataProvider` and `usePlanData(): { status: 'loading' | 'ready' | 'error'; data: PlanData | null; reload: () => Promise<void> }`. It loads once on mount.

- [ ] **Step 1: Write the failing tests.**
  - `fromPlanRows(toPlanRows(plan))` deep-equals `plan`, for `generatePlan` on the Plan 2a HM spot input and on one FM input with a week 0.
  - `savePlan` with `firstResult` does the inserts in the order results, vdot_history, rpc, with `p_disclaimer_accepted: true`.
  - `savePlan` without it calls only the rpc.
  - The rpc rejecting with a fetch error returns `network` (Review Focus 3, data half).
  - `loadPlanData` with no rows returns `{ vdot: null, active: null }`.
  - The provider shows `loading`, then `ready`, and `reload` reads again.
- [ ] **Step 2:** Run them. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): plan data layer (load active plan and VDOT, save through create_plan)`.

### Task 3: Create-plan form

**Files:**
- Create `src/screens/create-plan/{CreatePlanScreen.tsx,useCreatePlanScreen.ts,CreatePlanScreen.styles.ts,createPlan.logic.ts,__tests__/}` and `src/data/planDraft.ts`.
- Fill in `src/app/create-plan/index.tsx`.
- Modify `vi.ts`, and export `formatDurationInput` and `toIsoDate` from `src/components/index.ts`; they are already in `ResultForm/resultForm.logic.ts`.

**Interfaces:**
- Consumes Task 1 (`getPendingResult`) and Task 2 (`usePlanData`).
- `createPlan.logic.ts`:
  - `toPlanInput(values: CreatePlanValues, vdot: number, today: IsoDate): { ok: true; input: PlanInput } | { ok: false; errors: CreatePlanErrors }`. It parses goal time with core `parseDuration` and km with `parseKm`, and maps `validatePlanInput` errors to their fields.
  - `formBlocks(input: PlanInput): MinimumCheck['block']` is `checkMinimums(input, null).block`.
- `planDraft.ts`: `setPlanDraft(d: { input: PlanInput; firstResult: RaceResult | null } | null)` and `getPlanDraft()`.
- VDOT comes from `data.vdot`, or else from the pending result (`vdotFromResult` rounded to 1 decimal, D4d), or else the D4h notice. `firstResult` is the pending result only when `data.vdot` is null.
- The pinned button is "Tiếp tục".
  - On a tap, errors show inline, and any block shows as one line per code above the button.
  - When valid, the form calls `setPlanDraft(...)` and `router.push('/create-plan/generating')`.
- Fields:
  - Mục tiêu: chips HM / FM.
  - Ngày thi đấu: DatePicker.
  - Thời gian mục tiêu: TextField with `formatDurationInput`.
  - Số buổi mỗi tuần: chips 3–6.
  - Ngày chạy dài: chips T2…CN.
  - Km mỗi tuần hiện tại, and Chạy dài nhất 30 ngày qua (km): TextFields with a decimal pad.
  - Chạy được 5K không nghỉ: chips Có / Không.
  - There is no disclaimer here (D4k).

- [ ] **Step 1: Write the failing tests.** Logic tests, plus a screen test with the real hook:
  - Race date 55 or 141 days out shows the date error, and the generating route is not pushed (Review Focus 1).
  - Goal time `1:45` for HM shows the duration error.
  - HM at 8 km/week shows the `hmKmTooLow` line and does not push (Review Focus 2).
  - A valid HM form stores the draft and pushes `/create-plan/generating`.
  - No VDOT and no pending result shows the D4h notice and a "Về Pace" button.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Reuse `ChipGroup`, `TextField`, `ListRow`, `Section`, `Button` and `ScreenHeader`.
- [ ] **Step 4:** Run all checks, then the `ui-ux-pro-max` pre-delivery checklist at text sizes 1× and 1.5×. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): create-plan form with inline input and minimum checks`.

### Task 4: Generating and review screens

**Files:**
- Create `src/screens/plan-generating/{PlanGeneratingScreen.tsx,usePlanGeneratingScreen.ts,PlanGeneratingScreen.styles.ts,generating.logic.ts,__tests__/}`.
- Create `src/screens/plan-review/{PlanReviewScreen.tsx,usePlanReviewScreen.ts,PlanReviewScreen.styles.ts,__tests__/}`.
- Routes `src/app/create-plan/{generating,review}.tsx`.
- Modify `vi.ts`.

**Interfaces:**
- Consumes `getPlanDraft` (Task 3), `savePlan` and `usePlanData().reload` (Task 2), and `setPendingResult(null)` (Task 1).
- `generating.logic.ts`:
  - `GENERATING_STEP_MS = 1000`.
  - `GENERATING_STEPS = ['vdot', 'phases', 'volume', 'sessions', 'safety'] as const`.
  - `checkPlan(input: PlanInput): { plan: Plan; goal: ReturnType<typeof goalCheck>; minimums: MinimumCheck }`. It runs `generatePlan`, `goalCheck(input, N)` with N = `planCalendar(...).weeks.length`, and `checkMinimums(input, plan)`.
- Generating:
  - On mount, it runs `checkPlan` once and stores the result in the draft.
  - It reveals step i at `i × GENERATING_STEP_MS`. A step shows a spinner while current and a check when done.
  - After the 5th step it calls `router.replace('/create-plan/review')`.
  - Timers are cleared on unmount, and back is allowed (D4l).
  - It announces "Đang tạo giáo án" at the start and "Đã tạo xong, mời xem lại" at the end.
  - With no draft (opened by a deep link), it replaces to `/create-plan`.
- Step copy:
  - vdot: "Tính pace 5 vùng từ VDOT {{vdot}}"
  - phases: "Chia {{weeks}} tuần thành các giai đoạn tập"
  - volume: "Xếp km từng tuần, tăng tối đa 10%"
  - sessions: "Sắp các buổi chất lượng và chạy dài"
  - safety: "Kiểm tra giới hạn an toàn"
  - title: "Đang tạo giáo án"
- Review:
  - It shows the goal label, warnings, the summary "{{weeks}} tuần · đỉnh {{peakKm}} km/tuần · chạy dài nhất {{longKm}} km" and the disclaimer checkbox (`accessibilityRole="checkbox"`, `accessibilityState.checked`).
  - Pinned buttons: "Tạo giáo án", enabled once ticked and busy while saving, and "Sửa thông tin", which goes back to the form.
  - On success: `setPendingResult(null)`, `setPlanDraft(null)`, `reload()`, `router.replace('/today')`.
- Review copy:
  - Goal labels:
    - conservative: "Mục tiêu an toàn, có thể còn thấp"
    - achievable: "Mục tiêu khả thi"
    - ambitious: "Mục tiêu tham vọng"
    - unrealistic: "Mục tiêu khó đạt. Gợi ý: {{time}}"
  - FM finish goal: "Mục tiêu hoàn thành, chưa phải thành tích".
  - FM over-predict: "VDOT từ cự ly ngắn thường đoán marathon nhanh hơn thực tế."
  - One line per warn code.
  - Disclaimer: "Tôi hiểu giáo án chỉ mang tính tham khảo, dựa trên phương pháp Jack Daniels, không thay lời khuyên y tế. Tôi tự chịu trách nhiệm khi tập luyện."

- [ ] **Step 1: Write the failing tests** (jest fake timers for generating):
  - At 4999 ms the generating screen has not navigated, and 4 checks show. At 5000 ms it replaces to `/create-plan/review`.
  - The vdot and phases lines show the real VDOT and week count.
  - Unmounting at 2000 ms leaves no pending timer.
  - With no draft, it replaces to `/create-plan`.
  - On review, "Tạo giáo án" is disabled until the disclaimer is ticked, and the goal label and summary show.
  - Save succeeds: `savePlan` gets the draft's `firstResult`, then the screen replaces to `/today`.
  - Save fails with `network`: the error shows. A second tap calls the rpc again with no second results insert (Review Focus 3).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks and the pre-delivery checklist, including Reduce Motion on. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): plan generating steps and review screen with the disclaimer`.

### Task 5: SessionCard and the Today screen

**Files:**
- Create `src/components/SessionCard/{SessionCard.tsx,SessionCard.styles.ts,sessionCard.logic.ts,__tests__/}` and export it from `src/components/index.ts`.
- Create `src/screens/today/{TodayScreen.tsx,useTodayScreen.ts,TodayScreen.styles.ts,today.logic.ts,__tests__/}` and fill in `src/app/(tabs)/today.tsx`.

**Interfaces:**
- `sessionLines(session: Session, paces: ZonePaces): { zone: StepZone; text: string; pace: string | null }[]`:
  - E distance gives "8 km" with pace `formatMinSec(E.fast)–formatPace(E.slow)`.
  - Reps give "5 × 1000 m" with the zone pace, plus a line "nghỉ 400 m chạy nhẹ" when `recoveryM` is set.
  - Strides give "6 × 20 giây" at R pace.
  - A `race` step gives the race distance with pace `null`, because spec 7.4 never sets a pace from the goal time.
- `SessionCard` props: `{ title: string; date: string; km: string; lines: ReturnType<typeof sessionLines> }`. Each line shows its `ZoneBadge`.
- Kind titles:
  - easy: "Chạy nhẹ"
  - long: "Chạy dài"
  - quality: "Bài chất lượng"
  - test: "Chạy test"
  - race: "Ngày thi đấu"
- `todayView(plan: Plan | null, today: IsoDate): { kind: 'noPlan' } | { kind: 'session'; session: Session } | { kind: 'rest'; next: Session | null } | { kind: 'beforeStart'; first: Session } | { kind: 'finished' }`.
- Today shows:
  - the SessionCard with paces from `pacesForVdot(data.vdot)`;
  - the static heat note "Trên 28°C, chạy theo cảm giác, không theo pace." (spec 6);
  - for `noPlan`, "Chưa có giáo án" and a "Tạo giáo án" button to `/create-plan`.

- [ ] **Step 1: Write the failing tests.**
  - `sessionLines` gives the exact strings above for an E run, an I session with recovery, strides, and a race.
  - `todayView` gives each kind:
    - today on a session date gives `session`;
    - a rest day gives `rest` with the next session;
    - before the first session gives `beforeStart`;
    - after race day gives `finished`;
    - a null plan gives `noPlan` (Review Focus 4).
  - The Today screen with the real hook shows the session title, a zone pace and the heat note.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks and the pre-delivery checklist. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): Today screen and shared SessionCard`.

### Task 6: Plan screen and session detail

**Files:** Create `src/screens/plan/{PlanScreen.tsx,usePlanScreen.ts,PlanScreen.styles.ts,plan.logic.ts,__tests__/}` and `src/screens/session/{SessionScreen.tsx,useSessionScreen.ts,SessionScreen.styles.ts,__tests__/}`. Fill in `src/app/(tabs)/plan.tsx` and `src/app/session/[date].tsx`.

**Interfaces:**
- `planWeeks(plan: Plan, today: IsoDate)` returns, per week:
  - `title`, e.g. "Tuần 3 · Giai đoạn II", or "Tuần 0" for week 0;
  - `km`, as "42 km";
  - `tags` from recovery / taper / test, shown as "Tuần hồi phục", "Giảm tải" and "Tuần test";
  - `sessions`, each `{ date, dayLabel: 'T2 15/12', title, km, isToday }`.
- Weeks are listed Mon–Sun in a scroll view, and the current week is scrolled into view. Tapping a session pushes `/session/[date]`.
- No drag-to-reschedule and no completion % (that is 3b, D4a).
- The session screen shows one `SessionCard` for `date`, or "Không có buổi tập ngày này" when there is none.

- [ ] **Step 1: Write the failing tests.**
  - `planWeeks` gives the titles, tags and day labels for the HM spot plan.
  - Week 0 has the title "Tuần 0".
  - `isToday` marks exactly one session.
  - The Plan screen with the real hook lists every week. Tapping a session pushes `/session/<date>`.
  - The session screen shows the card for a session date and the empty message for any other date.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks and the pre-delivery checklist. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): Plan screen by week and session detail`.

---

## Done for Plan 3a

- A signed-out runner computes paces, taps "Tạo giáo án", signs in and lands on the create-plan form with their result. They continue, watch about 5 s of real generating steps, review the goal and warnings, tick the disclaimer and create the plan. They then see Today and the Plan with paces from their VDOT.
- All checks pass, and each new screen passed the pre-delivery checklist.
- Left for 3b (D4a): logging, VDOT updates, Pace history and "Enter new result", Profile and sign out, delete account, completion %, the 5K time-trial guide. Apple sign-in stays Plan 2b Task 6.
