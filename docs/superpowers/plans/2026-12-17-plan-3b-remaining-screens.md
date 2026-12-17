# PacePlan Plan 3b: VDOT Update, Pace History, Profile and Reading Pages Implementation Plan

**Status (2026-12-17):** Draft, waiting for the owner's review. The design behind it is approved.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A runner updates or corrects their VDOT from a race result, manages their personal data and account in a Profile tab, and can read the terms, privacy policy, health note and help in the app.

**Architecture:**
- **Core:** one pure function, `vdotUpdate`, holds every rule of spec 7.5, for a new result and for a correction.
- **Data:** `PlanData` also loads the VDOT history. Paces are never stored: each session takes the VDOT in force on its date, so an update needs no rewrite of the plan.
- **Screens:** one result screen serves new results, results from a plan session, and corrections. One reading screen serves every text page.

**Tech Stack:** as Plan 3a. No new npm dependency (`expo-constants` and `expo-linking` are installed).

**Spec:** `docs/superpowers/specs/2026-12-17-remaining-m1-screens-design.md` (the design; "D§n" below) and `docs/spec.md` 5.6, 6, 7.2, 7.5, 7.10.

## Global Constraints

- iPhone only, km only, dark only. Short UI strings live in `apps/mobile/src/i18n/vi.ts`; page texts live in `apps/mobile/src/content/pages.ts`. Zone letters stay `E/M/T/I/R`. Pace is written `5:12/km`, VDOT with a comma (`51,3`). Dates use the runner's local calendar day (`toIsoDate`).
- The app never computes paces or training rules itself. Thresholds live in `packages/core/src/rules.ts` with a source label.
- The runner confirms every VDOT change. It never rewrites sessions.
- No schema or RLS change. Personal data never goes to logs or analytics.
- No run log, "done" mark, completion % or 5K guide: sync is the next MVP.
- UI rules: CLAUDE.md "UI code structure" and `docs/design-system/pace-plan/UI-RULES.md`. Action buttons are pinned at the bottom. Every new screen passes the `ui-ux-pro-max` pre-delivery checklist at text sizes 1× and 1.5×.
- No new npm dependency without asking the owner.
- **All checks** = `npm test`, `npm run typecheck`, `npm run lint`. Never disable a test or lint rule.
- Do not commit. End each task with the suggested commit message and the files to stage; the owner reviews and commits. No co-author trailer.
- Work on a new branch from `develop` (Plan 3a is merged, PR #32). Paths below are under `apps/mobile/` unless they start with `packages/` or `docs/`.

## Review Focus

1. **VDOT goes from 50 to 52 in a 2Q plan.** A future week training at 48 moves to 50; yesterday's session keeps its old paces. → Task 2.
2. **A mistyped result drops the VDOT from 50 to 38, and the runner corrects it the next day.** It becomes 50,4 at once, with no 3-week wait and no second history entry. → Tasks 1, 2 and 4.
3. **Saving fails half way and the runner taps again.** No second result and no second history entry. → Tasks 2 and 3.
4. **The runner leaves create-plan half way, edits their weight in Profile, then creates a plan.** The old typed weight does not overwrite the new one. → Task 6.
5. **The app reopens after midnight on the day a VDOT was applied.** "Applied on" and the 3 weeks use the runner's local day, not UTC. → Task 2.

---

## File structure

```
packages/core/src/
  rules.ts                       # + VDOT_UPDATE
  vdotUpdate.ts
apps/mobile/
  scripts/licenses.mjs           # writes src/content/licenses.json
  src/app/(tabs)/profile.tsx, src/app/{new-result,personal-info,delete-account}.tsx, src/app/page/[name].tsx
  src/content/{contact,pages}.ts, src/content/licenses.json
  src/data/vdotApi.ts            # saveVdot, correctVdot, removeVdot
  src/data/sessionPaces.logic.ts # replaces weekPaces.logic.ts
  src/data/testData.ts           # planData(patch) for tests
  src/components/Checkbox/       # moved from plan-review
  src/components/PersonalFields/ # the five optional fields, their checks and form model
  src/screens/{my-pace,new-result,page,profile,personal-info,delete-account}/
```

Suggested PRs: Tasks 1–2; Tasks 3–4; Task 5; Tasks 6–7.

---

### Task 1: VDOT update rules in core

**Files:**
- Create: `packages/core/src/vdotUpdate.ts`
- Modify: `packages/core/src/rules.ts`, `packages/core/src/index.ts`, `CLAUDE.md` (line 5: runs come from Apple Health sync in M2, no manual log)
- Test: `packages/core/test/vdotUpdate.test.ts`

**Interfaces (produces):**

```ts
// rules.ts, [CHOSEN] spec 7.5
VDOT_UPDATE = { maxRaise: 2, minDaysBeforeRaise: 21, noise: 1 }

// vdotUpdate.ts
/** A confirmed VDOT: the day it was applied and the date of the result behind it. */
type VdotPoint = { vdot: number; appliedOn: IsoDate; resultDate: IsoDate | null };
type VdotUpdate =
  | { kind: 'first'; vdot: number }
  | { kind: 'raise'; vdot: number; capped: boolean }
  | { kind: 'lower'; vdot: number }
  | { kind: 'keep'; reason: 'old' | 'same' | 'noise' | 'badConditions' }
  | { kind: 'keep'; reason: 'tooSoon'; from: IsoDate };
/** `before`: the VDOT in force, null when there is none. `on`: the day the new VDOT would apply. */
vdotUpdate(args: { result: { vdot: number; date: IsoDate }; badConditions: boolean; before: VdotPoint | null; on: IsoDate }): VdotUpdate;
```

- A new result passes the newest entry as `before` and today as `on`. A correction passes the entry before the wrong one, and the day the wrong one was applied.
- Check in this order: no `before` (first), old, same, then bad conditions and noise (lower) or too soon (higher).
- Compare in tenths, `Math.round((result − before) * 10)`: 50.3 − 49.3 is not exactly 1 in floats. Return VDOT at one decimal.
- "Old" reuses `RESULT_AGE.staleAfterDays`, counted to `on`.

- [ ] **Step 1: Write the failing tests.** `before` is 50, applied `2026-11-01`, `resultDate: null`; `on` and the result date are `2026-12-17`; no bad conditions, unless said:

| Result | Expected |
| --- | --- |
| 51.3 | raise 51.3, not capped |
| 52 / 54 | raise 52, not capped / capped |
| 51.3, `before` applied `2026-11-26` (21 days) | raise |
| 51.3, `before` applied `2026-11-27` | keep, `tooSoon`, from `2026-12-18` |
| 50 | keep, `same` |
| 49; and 49.3 against 50.3 | keep, `noise` |
| 48.9, also with `before` applied `2026-12-16` | lower 48.9 |
| 47 with bad conditions | keep, `badConditions` |
| 51.3 with bad conditions | raise |
| 54, result 84 / 85 days old | raise / keep `old` |
| 54, result on `before.resultDate` / one day after it | keep `old` / raise |
| 38 with `before: null` | first 38 |

- [ ] **Step 2:** Run `npm test --workspace packages/core`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(core): VDOT update rules`.

---

### Task 2: VDOT history in the data layer, paces by date

**Files:**
- Create: `src/data/vdotApi.ts`, `src/data/sessionPaces.logic.ts`, `src/data/testData.ts`
- Delete: `src/data/weekPaces.logic.ts`
- Modify: `src/data/planApi.ts`, `src/auth/__mocks__/supabase.ts` (`fakeQuery` gains `update`, `delete`), `src/components/ResultForm/resultForm.logic.ts` (`fromIsoDate(d: IsoDate): Date`, local midnight), `useTodayScreen.ts`, `useSessionScreen.ts`, the tests that build `PlanData` by hand
- Test: `src/data/__tests__/{planApi,vdotApi}.test.ts`, `src/data/__tests__/sessionPaces.logic.test.ts`

**Interfaces (produces):**

```ts
// planApi.ts
type VdotEntry = { id: number; vdot: number; appliedOn: IsoDate;
  result: (RaceResult & { id: number; badConditions: boolean }) | null };
type PlanData = { /* as today */ vdotHistory: VdotEntry[] }; // newest first; `vdot` is the first entry's, or null

// vdotApi.ts; DataError as in planApi.ts
type Write = { ok: true } | { ok: false; error: DataError };
saveVdot(args: { userId: string; result: RaceResult; badConditions: boolean; vdot: number; resultId?: number }):
  Promise<{ ok: true } | { ok: false; error: DataError; resultId?: number }>;
correctVdot(entry: VdotEntry, next: { result: RaceResult; badConditions: boolean; vdot: number }): Promise<Write>;
removeVdot(entry: VdotEntry): Promise<Write>;

// sessionPaces.logic.ts
sessionPaces(data: PlanData, week: Week, date: IsoDate): ZonePaces | null; // null without an active plan
```

- One query loads the history with its results: `id, vdot, applied_at, results(id, distance_m, duration_s, result_date, bad_conditions)`, ordered by `applied_at` descending. It replaces the query for the current VDOT. `appliedOn` is the local day of `applied_at`.
- `saveVdot` inserts the result (`source: 'pace'`), then the entry; `resultId` skips the first insert. `savePlan` uses it for its first result and keeps its own signature and retry behavior.
- `correctVdot` updates the result row, then the entry's `vdot`, never `applied_at`. `removeVdot` deletes the entry, then its result. Both can be repeated safely after a failure.
- `sessionPaces`: base = the newest entry with `appliedOn <= date`, else the oldest entry, else `input.vdot`. The week trains at `base + (week.vdot − input.vdot)`, or at `base` when the week has no VDOT.

- [ ] **Step 1: Write the failing tests.**
  - `loadPlanData` maps entries with and without a result. An entry with `applied_at` `2026-12-16T18:30:00Z` has `appliedOn: '2026-12-17'` in Vietnam time (Review Focus 5); fix the test time zone to `Asia/Ho_Chi_Minh` if Jest does not set one.
  - `saveVdot`: both payloads; a failed entry insert returns `resultId`; with `resultId` only the entry is inserted. The existing `savePlan` tests pass unchanged.
  - `correctVdot` sends no `applied_at` and no insert. `removeVdot` deletes the entry before the result. Status 0 gives `network`.
  - `sessionPaces`, plan input 50, week VDOT 48, history 50 (applied 01/11) then 52 (applied 17/12) (Review Focus 1): 16/12 → `pacesForVdot(48)`; 17/12 and later → `pacesForVdot(50)`; a week without its own VDOT → 50, then 52. A date before every entry uses the oldest one.
- [ ] **Step 2:** Run `npm test --workspace apps/mobile`. Expected: FAIL.
- [ ] **Step 3:** Implement. `planData(patch: Partial<PlanData>): PlanData` defaults to empty; use it in the fixtures you touch.
- [ ] **Step 4:** Run all checks. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(mobile): load the VDOT history and take paces by session date`.

---

### Task 3: Pace tab with history, and the new-result screen

**Files:**
- Create: `src/screens/my-pace/`, `src/screens/new-result/` (with `newResult.logic.ts`), `src/app/new-result.tsx`
- Move: `src/screens/plan-review/components/Checkbox/` → `src/components/Checkbox/`
- Modify: `src/app/(tabs)/pace.tsx` (exports `MyPaceScreen`), `src/app/_layout.tsx` (route, signed in only), `src/components/ResultForm/useResultForm.ts` (option `initial?: Partial<FormValues>`), `vi.ts`
- Test: `MyPaceScreen.test.tsx`, `NewResultScreen.test.tsx`, `newResult.logic.test.ts`, `useResultForm.test.ts`, `routes.test.tsx`

**Interfaces:**
- Consumes `vdotUpdate`, `saveVdot`, `PlanData.vdotHistory`, `useResultForm`, `ZoneTable`.
- Produces the route `/new-result`, optional params `distance` (`DistanceChoice`) and `date` (`IsoDate`).
- Produces `proposalView(update: VdotUpdate, shown: { from: number; result: number }, t): { title: string; notes: string[]; canApply: boolean }` in `newResult.logic.ts`.

**Pace tab (`MyPaceScreen`):** without a VDOT it renders `PaceScreen`. With one: the VDOT and "Áp dụng từ 17/12/2026", `ZoneTable`, "Lịch sử VDOT" (a row per entry: date applied, "5 km trong 20:00", VDOT) and a pinned "Nhập kết quả mới". Loading and error use `StatusView`.

**New result:** `ResultForm`, the checkbox "Điều kiện xấu (nóng, dốc, gió, ốm)" and a pinned "Tính". "Tính" computes the proposal once and keeps it in state; any edit clears it. Every outcome also shows "VDOT của kết quả này: 54,0 (ước tính)". The zone table shows the new paces when the VDOT can be applied, else the paces of the result.

| Outcome | Title | Note |
| --- | --- | --- |
| raise | "VDOT 50,0 → 51,3" | — |
| raise, capped | "VDOT 50,0 → 52,0" | "Mỗi lần chỉ tăng tối đa 2 điểm. Lần tăng sau cần một kết quả mới." |
| lower | "VDOT 50,0 → 47,5" | "Gần đây bạn có bị ốm hoặc nghỉ tập không?" |
| `tooSoon` | "Giữ VDOT 50,0" | "Cần giữ pace ít nhất 3 tuần. Có thể tăng VDOT từ 18/12/2026." |
| `same`, `noise` | "Giữ VDOT 50,0" | "Kết quả gần bằng VDOT hiện tại." |
| `badConditions` | "Giữ VDOT 50,0" | "Điều kiện xấu nên kết quả này không tính." |
| `old` | "Giữ VDOT 50,0" | "Cần một kết quả mới hơn kết quả đang dùng, và không quá 12 tuần." |

The 2 points, 3 weeks and 12 weeks are params from `rules.ts`. With `canApply` the buttons are "Cập nhật VDOT" and "Giữ VDOT cũ"; otherwise "Đóng". "Cập nhật VDOT" saves, reloads, and returns to `/pace` with nothing stacked above the tabs. Use the `busy` ref pattern of `usePlanReviewScreen`. Make the save errors in `vi.ts` general ("Không lưu được. Thử lại nhé.").

- [ ] **Step 1: Write the failing tests.**
  - `proposalView`: one case per row of the table.
  - Confirming 51,3 saves 51.3; confirming a capped 54 saves 52. A `keep` outcome never writes.
  - The entry insert fails after the result was stored: the retry passes `resultId` (Review Focus 3). Editing the form after that failure drops `resultId`.
  - A double tap saves once. A network error shows its text and keeps the form.
  - Editing a field after "Tính" removes the proposal and its buttons.
  - Params `distance=HM&date=2026-12-13` fill the form; without params it starts as today.
  - Pace tab: the calculator without a VDOT; with one, the history newest first; an entry without a result shows no result line.
  - `/new-result` without a VDOT goes to `/pace`; signed out it lands on the calculator.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks and the pre-delivery checklist. On the simulator with a 2Q plan, raise the VDOT by 2: today's and later paces change, past ones do not. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(mobile): update VDOT from a new result, with its history`.

---

### Task 4: Correct the newest result, and enter one from the plan

**Files:**
- Modify: `src/screens/my-pace/`, `src/screens/new-result/`, `src/screens/session/`, `vi.ts`
- Test: `MyPaceScreen.test.tsx`, `NewResultScreen.test.tsx`, `SessionScreen.test.tsx`

**Interfaces:**
- Consumes `correctVdot`, `removeVdot`, `vdotUpdate`, `proposalView`, `/new-result`.
- Produces the param `edit=1` of `/new-result`.

**Correction:** the newest history entry has "Sửa" when it has a result. The screen is titled "Sửa kết quả" and starts with that result and its conditions. `vdotUpdate` runs with `before` = the second entry (or null) and `on` = the newest entry's `appliedOn`.
- `first`, `raise`, `lower`: the title shows the wrong VDOT and the corrected one ("VDOT 38,0 → 50,4"); "Lưu sửa đổi" calls `correctVdot`. This also holds when only the date or distance changes and the VDOT stays equal.
- `keep`: "VDOT 38,0 → 50,0" and "Kết quả đúng không làm đổi VDOT, nên VDOT trước đó được dùng lại.", with the reason's note. "Lưu sửa đổi" calls `removeVdot`.
- "Hủy" goes back and changes nothing.

**From the plan:** the detail of race day, and of a session with `raceSlot`, has a pinned "Nhập kết quả" (primary, above "Đóng") when its date is today or earlier. It opens `/new-result?date=…`; race day adds `distance=HM` or `FM`.

- [ ] **Step 1: Write the failing tests.**
  - History 50 (01/11), then 38 (16/12), today 17/12: correcting to a result worth 50.4 calls `correctVdot` with 50.4 and no insert (Review Focus 2).
  - The same history, corrected to a result worth 49.5: the screen says the old VDOT comes back, and `removeVdot` runs after the confirm only.
  - One entry only: corrected to 45, it calls `correctVdot` with 45.
  - "Sửa" shows on the newest entry only, and not when it has no result.
  - Session detail: the button shows on race day and after it, not the day before; on a past `raceSlot` session; never on an easy session.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks and the pre-delivery checklist. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(mobile): correct the newest result and enter one from the plan`.

---

### Task 5: Reading pages

**Files:**
- Create: `src/content/contact.ts`, `src/content/pages.ts`, `src/content/licenses.json` (generated), `scripts/licenses.mjs`, `src/screens/page/`, `src/app/page/[name].tsx`
- Modify: `src/app/_layout.tsx` (outside both guards), `src/components/ListRow/` (`onPress?: () => void`: a button with a chevron and a pressed state), `src/screens/{sign-in,pace,plan-review}/`, `package.json` (script `licenses`), `vi.ts`
- Test: `PageScreen.test.tsx`, `src/content/__tests__/licenses.test.ts`, `ListRow.test.tsx`, `SignInScreen.test.tsx`, `PaceScreen.test.tsx`, `PlanReviewScreen.test.tsx`, `routes.test.tsx`

**Interfaces (produces):**

```ts
// contact.ts: facts the owner fills in before release (roadmap, Plan 4 gate)
CONTACT: { email: string | null; operator: string | null; serverRegion: string | null }; // all null now
// pages.ts
type PageName = 'terms' | 'privacy' | 'health' | 'help' | 'about' | 'licenses';
type Page = { title: string; updated?: IsoDate; sections: { heading: string; body: string }[]; links?: PageName[] };
PAGES: Record<PageName, Page>;
```

- Copy the texts exactly from D§8. A missing contact fact shows as `[chưa điền]`. `terms` and `privacy` have `updated: '2026-12-17'`.
- Titles: "Điều khoản sử dụng", "Chính sách quyền riêng tư", "Lưu ý sức khỏe", "Hướng dẫn và câu hỏi thường gặp", "Giới thiệu", "Giấy phép".
- `about` also shows "Phiên bản 1.0.0" (from `expo-constants`) and links to the other five pages. With `CONTACT.email` set it has a pinned "Gửi email góp ý" that opens `mailto:`; if no mail app opens, the address is shown as text. Without an email there is no button.
- `licenses.mjs` writes one section per direct dependency of `apps/mobile/package.json`, except `@paceplan/core`: name and version, then the text of its license file. Without a license file (`@expo/ui`, `expo-router`, `react-native-unistyles`) it writes the `license` field and the repository URL. The font package gets `LICENSE` and `LICENSE_FONT`.
- The screen: `ScreenHeader`, sections, links as `ListRow`s, a pinned "Đóng". An unknown name shows "Không tìm thấy trang". Use a `FlatList`, because the licenses are long.

**Links:**
- Sign-in, above the buttons: "Khi tiếp tục, bạn đồng ý với Điều khoản sử dụng và Chính sách quyền riêng tư.", each name an `AppText` with `accessibilityRole="link"`.
- `PaceScreen`, below the form and result: a "Giới thiệu" row.
- Plan review, below the checkbox: a "Lưu ý sức khỏe" row.

- [ ] **Step 1: Write the failing tests.**
  - Each page opens signed out and signed in, with its title and first paragraph; an unknown name shows the message.
  - About: the version; no email button with `email: null`; with an email, the button opens `mailto:`, and a rejected `openURL` shows the address.
  - `licenses.test.ts`: `licenses.json` holds every direct dependency with its installed version, so a stale file fails CI.
  - Sign-in: both links open their page. Plan review: opening the health note and coming back keeps the box ticked.
  - `ListRow` with `onPress` is a button; without it nothing changes.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement, then run `npm run licenses --workspace apps/mobile`.
- [ ] **Step 4:** Run all checks and the pre-delivery checklist; check with VoiceOver that both sign-in links can be reached. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(mobile): terms, privacy, health, help, about and license pages`.

---

### Task 6: Profile tab and personal data

**Files:**
- Create: `src/screens/profile/`, `src/screens/personal-info/`, `src/components/PersonalFields/`, `src/app/(tabs)/profile.tsx`, `src/app/personal-info.tsx`
- Modify: `src/app/(tabs)/_layout.tsx`, `src/app/_layout.tsx`, `src/screens/runner-profile/` (uses `PersonalFields`), `vi.ts`
- Test: `ProfileScreen.test.tsx`, `profile.logic.test.ts`, `PersonalInfoScreen.test.tsx`, `personal.logic.test.ts`, `routes.test.tsx`

**Interfaces:**
- Consumes `saveProfile`, `signOut`, `ListRow.onPress`, the `/page/…` routes.
- Produces, moved out of `runner-profile` with no change in behavior:

```ts
type PersonalValues = Pick<ProfileValues, 'name' | 'birthYear' | 'sex' | 'weightKg' | 'heightCm'>;
readPersonal(v: PersonalValues, today: IsoDate): { personal: Profile; errors: PersonalErrors };
personalValues(p: Profile | null): PersonalValues;       // saved data as typed text
<PersonalFields form={PersonalForm} />                   // the five fields
```

`PERSONAL_LIMITS` and `birthYearRange` move with them.

**Profile** (layout D§6, without the 5K row): tab "Hồ sơ", SF symbol `person.crop.circle`, last.
- Card: "Minh · Nam · 1990" and "65 kg · 172 cm", empty fields left out; with none, "Thêm thông tin cá nhân". Tapping it opens `/personal-info`.
- "Mục tiêu": goal (with the FM plan name), race date, goal time, "4 buổi mỗi tuần"; or "Chưa có giáo án".
- "Tạo giáo án mới": with an active plan, first an `Alert` with "Giáo án hiện tại sẽ được lưu trữ khi bạn lưu giáo án mới.", "Tiếp tục", "Hủy".
- "Trợ giúp": help, health, about. "Pháp lý": terms, privacy. "Tài khoản": "Đăng xuất" (at once); Task 7 adds "Xóa tài khoản".

**Personal info:** `PersonalFields` and a pinned "Lưu", enabled when the values are valid and changed. Saving calls `saveProfile`, `clearPlanDraft()`, `reload()`, then goes back. The draft is cleared because it keeps its own typed copy of these fields.

- [ ] **Step 1: Write the failing tests.**
  - The card with all fields, with weight only, and with none.
  - The goal of an HM plan, an FM plan, and no plan.
  - "Tạo giáo án mới" opens `/create-plan` only after "Tiếp tục"; without an active plan, at once.
  - "Đăng xuất" calls `signOut`; in `routes.test.tsx` it lands on the signed-out calculator.
  - Personal info: pre-filled; emptying the name saves `displayName: null`; weight `300` shows the bounds error and disables "Lưu"; a network error keeps the typed values.
  - A draft with weight 70, then Personal info saved with 65: create-plan starts with 65 (Review Focus 4).
  - The existing `RunnerProfileScreen` tests pass unchanged.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks and the pre-delivery checklist. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(mobile): Profile tab with personal data, goal and sign out`.

---

### Task 7: Delete account

**Files:**
- Create: `src/screens/delete-account/`, `src/app/delete-account.tsx`
- Modify: `src/screens/profile/`, `src/app/_layout.tsx`, `src/components/ListRow/` (`tone?: 'danger'`), `src/components/Button/` (variant `danger`: `surfaceRaised` with `danger` text), `vi.ts`, the roadmap row 3b
- Test: `DeleteAccountScreen.test.tsx`, `ProfileScreen.test.tsx`, `routes.test.tsx`, `themes.test.ts` (contrast of `danger` on `surfaceRaised`)

**Interfaces:** consumes `deleteAccount()` from `src/auth/auth.ts`.

**Screen:** title "Xóa tài khoản", text "Tài khoản, giáo án, kết quả và hồ sơ của bạn sẽ bị xóa vĩnh viễn. Không thể khôi phục.", pinned "Xóa vĩnh viễn" (danger) and "Giữ tài khoản". While deleting, both buttons are disabled and the back gesture is off. On success the session ends and the route guard shows the calculator. Errors: "Không xóa được tài khoản. Thử lại nhé." or `errors.saveNetwork`.

- [ ] **Step 1: Write the failing tests.**
  - The Profile row opens the screen and deletes nothing.
  - "Xóa vĩnh viễn" tapped twice calls `deleteAccount` once. "Giữ tài khoản" goes back without calling it.
  - A failure shows its text, and the next tap tries again.
  - In `routes.test.tsx`, a successful delete lands on the signed-out calculator.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all checks, `npm run test:functions` and the pre-delivery checklist. Delete a test account on the local Supabase and check that its rows are gone. Expected: PASS.
- [ ] **Step 5: Suggested commit** `feat(mobile): delete the account after a confirmation screen`.

---

## Done for Plan 3b

- On the simulator with the local Supabase: raise the VDOT from a new result, correct it, enter a result from race day, edit the personal data, read every page signed in and signed out, sign out, and delete the account.
- All checks pass, and each new screen passed the pre-delivery checklist.

**Not in this plan:** Apple sign-in (Plan 2b Task 6, which also adds Apple to the privacy text); release and the contact facts (Plan 4); sync and everything that needs run data (next MVP).
