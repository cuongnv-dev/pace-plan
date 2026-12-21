# Fix the findings of the full app test

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** built 2026-12-21 (what was built differently: last section). Approved by the owner the same day, with the migration on the local stack and on the cloud, a commit after each task, and one agent per task.

**Goal:** every P1, P2 and P3 finding of the full app test of 2026-12-21 is fixed. The open questions, answered by the owner on 2026-12-21, have their own plan: `2026-12-21-test-question-decisions.md`.

**Architecture:** the causes are fixed where they are shared: km counting in `packages/core`, requests in `src/auth/supabase.ts`, loading and saving in `src/data` and `useSave`. Screens and texts follow. One database migration, applied before the app that needs it.

**Tech Stack:** as today. No new dependency.

**Spec:** `docs/spec.md`. Findings with places and reproductions: `.superpowers/qa/findings.md` (on the owner's Mac only). The ids below (A1, B3, S5) are its ids.

## Decisions to approve

| # | Decision | Why |
| --- | --- | --- |
| D1 | **B2:** Final 12 week 11 Q2 keeps its 4 × 400 m R with both choices of the I part (owner 2026-12-21) | The session is labelled IR in the book, and its printed total fits only with the R block |
| D2 | **B6, B8:** km now count timed jogs (at the slow E pace), walks (6 km/h) and the recovery after the last rep. The check that hides a plan as "too big" keeps counting as today | Measured on 3,600 marathon profiles: with the new km in that check, 24 of the 2,024 runners who are offered "Hai buổi chính mỗi tuần" (40–50 km a week) would lose it and get "Cơ bản". E runs get a little shorter, because the week's km already holds the jogs. On 3,600 half marathon profiles, 145 plans have fewer runs in total than today (46 with B3 alone, where the printed T session comes back); none becomes invalid and none loses fast km |
| D3 | **One migration** (A50, A70, A72, A73, A78), see Task 4, pushed to the cloud after its review (owner 2026-12-21). No RLS policy changes | CLAUDE.md: the schema changes only with the owner's word |
| D4 | **A41** (HM, seen only from VDOT 75): when the hard sessions of a week are longer than its km, the earliest Q besides the long-run day's becomes an E day | Reuses the rule of spec 7.3 for weeks with too many Q |
| D5 | **B14:** a week total is the nearest whole km, the percent uses the unrounded km, the plan total is the sum of the week totals | Running exactly what is printed then reads 100% |
| D6 | **A90:** the app declares Vietnamese as its language | Every text is Vietnamese |
| D7 | **A34:** the goal step says that a new plan replaces the current one, whichever way the runner came | Covers sign-in and links, not only Profile |
| D8 | **S6:** the goal and the training answers are kept on the phone until the plan is saved or the runner signs out. Name, birth year, sex, weight and height are not | An app killed at the review loses nothing but the personal fields |
| D9 | **A2:** the privacy wording is shown to the owner before it is committed. Retention times come from the providers' documents and our own settings, never from memory | Legal text |
| D10 | A new store build is needed (A78 and A90 change native code); the rest could go out as an update | — |
| D11 | Commit after each reviewed task, no push, no co-author line | The standing rule needs the owner's word per plan |

## Global Constraints

- Tests first: a finding that has a red test in the new test files uses that test; the others get one. No test or lint rule is disabled or weakened.
- The book wins; no new training rule beyond D2 and D4. Thresholds live in `packages/core/src/rules.ts` with their label.
- UI structure rules of `CLAUDE.md`; theme tokens only; all strings in `vi.ts` or `pages.ts`.
- A plan saved before this change must still open, with the km its stored steps give. `oldPlans.test.ts` stays green.
- Local stack only, in tests and in implementer tasks. The one thing that goes to the cloud is the reviewed migration of Task 4, pushed by the controller with the steps of `docs/release.md`; never `test:db`, `test:functions` or the E2E flows.
- Before a task is done: `npm test`, `npm run typecheck`, `npm run lint`; Task 4 also `npm run test:db`, `npm run test:functions`, `npm run gen:types`.

## Review Focus

1. A save whose answer is lost, then corrected and saved again: exactly one result and one plan, the last ones typed (Tasks 6, 7).
2. A failed or slow reload never takes away data that is on screen, and never shows one account's data to another (Task 5).
3. A plan saved by the current app version, opened by the new one: no crash, same sessions, same km as its steps give (Task 1).
4. Two taps on the same spot when a button changes under the finger: nothing is lost or saved twice (Task 7).
5. The new app on a phone with a stored Health connection and an old `run_logs` row without an end time: sync works, no duplicate run (Task 6).

## Order and pull requests

| PR | Tasks | Branch |
| --- | --- | --- |
| 1 | 0: the green tests of the full app test | `test/full-app` |
| 2 | 1, 2, 3: core | `fix/core-plan-findings` |
| 3 | 4, 5, 6: database, requests, sync | `fix/data-findings` |
| 4 | 7, 8, 9, 10: flows, texts, accessibility, layout | `fix/screen-findings` |
| 5 | 11: documents and tooling | `docs/findings` |

Each branch starts from the one before it. Tasks 1–3 and 4 touch different folders and may run at the same time; the others run in order.

---

### Task 0: Commit the green tests

Files: as listed in `.superpowers/qa/report.md` section 10. The red files wait for the task that turns them green.

- [ ] Run each listed file alone; commit the five groups with the messages of the report.

---

### Task 1: Km of a session (core)

**Files:** `packages/core/src/plan/{dates,limits,mondayWeeks,sessionMinutes,validate,types}.ts`, `plan/fm/{sessions,basic,basicTable}.ts`, `plan/hm/sessions.ts`; tests beside them; `sessionCard.logic.ts`, `planWeeks.logic.ts` in the app.

**Produces:** a timed recovery that covers ground stores both `recoveryS` (shown) and `recoveryM` (its estimate, whole metres), as timed runs already store `durationS` and `distanceM`. `sessionKm(session)` keeps its signature. New `printedKm(session)`: today's count, used only by the `sessionsOverWeek` check (D2).

| Id | Fix | Proven by |
| --- | --- | --- |
| B6 | Generators set `recoveryM` for `jog` (slow E pace of the week) and `walk` (`BASIC.walkKmh`); a standing `rest` counts 0. `sessionMinutes` and `restText` prefer `recoveryS` when both are there. `basicKm` in `basic.ts` goes: `sessionKm` now counts the walks | `sessionCardAllPlans`: "with jogs by time", "with walks" |
| B8 | `sessionKm` counts `repeat − 1` recoveries, plus one when `restsAfterLastRep` | `sessionCardAllPlans`: "the distances on the card add up" |
| A43 | A timed E piece of a book cell stores `floor(seconds / slow E pace × 1000)` metres, not km rounded up to 0.5. Whole E runs keep the 0.5 km rounding of spec 7.3 | new: 3 min E at 330 s/km = 545 m |
| B14 | D5: `weekSessionsKm` rounds to the nearest km; `planVolume.totalKm` sums the week totals; `weekDone` divides by the unrounded km | new: a week with one 2.58 km session, run 2.58 km, reads 3 km and 100% |

- [ ] Write the new tests, run them and the named red ones: they fail.
- [ ] Implement. An old step with only `recoveryS` counts as today; `oldPlans.test.ts` stays green.
- [ ] Compare the offered marathon plans of the 3,600 profiles before and after (weeks 12–26, VDOT 32–56, 30–130 km, 4–6 runs, Saturday and Sunday races): **no plan is lost and no default changes**. Otherwise stop and show the owner the numbers.
- [ ] Update spec 6 and 7.3 (Session model, week km). Commit `fix(core): count recoveries in the km of a session`.

---

### Task 2: Sessions as the book prints them (core)

**Files:** `plan/fm/{tables,sessions,basicTable,generate,cycle5}.ts`, `plan/hm/{generate,sessions}.ts`, `rules.ts`; tests beside them.

| Id | Fix | Proven by |
| --- | --- | --- |
| B1 | `TABLE_F12`: week 4 Q2 `T1(3, jg(1))`; week 3 Q2 `T2(4, jg(2))`; week 2 Q1 and Q2 `T2(3, jg(2))`; race week `X(4, T 1200, jg(2))`. Weeks 11 and 5 keep their rest | `tables.test.ts:127` corrected to the print, with the photo and page in its name |
| B2 | `TABLE_F12` week 11 Q2: 2 E + 6 × 1 km I (2 min E between) + 4 × 400 m R (3 min E between) + 2 E [DANIELS p373; photo 73; owner 2026-12-21] | `tables.test.ts`: the cell and its printed total of 13 miles |
| B3 | In the `printed` check of a week that is not race week, the numeric race-week codes in its days are the one E run: `minE` is added only when the week holds none. If the week also has a 45-min run, that run stays and is counted once | `printedWeeks`: "a Sunday race keeps the printed week 23"; new: 5 runs, VDOT 50, 33 / 41 / 49 km |
| A3 | `T5` without printed amounts: reps of exactly 5 min, as many as fit the cap (`timeReps`), rest 1 min; below the T floor an E run | new: every `T5` rep lasts 300 s for VDOT 30–85 |
| B4 | `abcde` default `D = C`; the cells of weeks 13–10 that name another row stay | new: weeks 18–14, D equals C |
| A41 | D4 | `sweep`: "every offered plan is valid", at VDOT 80 and above too (remove its F1 exception) |
| A42 | `tRestS` gives at least 60 s | `sweep`: "every rest between reps lasts some time" |
| A44 | HM E runs that replace a Q in weeks 22–23 get no strides | new: no strides in the last 21 days of any HM plan |
| B15 | `FM_CYCLE5.strides`: `[[8,6],[6,8],[8,6],[6,8],[8,8]]` for days + 1 and + 6 of cycle weeks 1–5 [DANIELS p355] | new: the ten counts |
| B16 | Refit the R constants so the printed rows at VDOT 38 and 72–75 are within 2 s/km, and add those rows to the fixture. If no fit keeps all rows within 2 s/km, keep the curve and correct the stated maximum in `rules.ts` and spec 7.1 | `paces.test.ts` with the added rows |

- [ ] One red test per row, then the fix, in this order; run core after each.
- [ ] Run the wide grids: `printedWeeks` for every FM plan and HM (split over parallel processes), `sweep` with 3 seeds.
- [ ] Commit per group: `fix(core): run the Final 12 T sessions with their easy-run recoveries` (B1), `fix(core): keep the printed week 23 before a Sunday race` (B3), `fix(core): follow the printed Basic, cycle and half marathon cells` (rest).

---

### Task 3: Checks and inputs (core)

**Files:** `input.ts`, `plan/input.ts`, `plan/validate.ts`, `runs.ts`, `paces.ts`; tests beside them.

**Produces:** `SyncedRun.endedAt: string | null`; `keepAnswers(deleted: RunLog[], added: SyncedRun[]): RunLog[]`; `validateLongestRunDraft` also returns `'longestRunMinTooShort'` and `'longestRunMinTooLong'`.

| Id | Fix |
| --- | --- |
| A47 | `validateResult` compares `shownVdot`, so 30.0 is accepted |
| A4 | A derived km below 5 or above 50 gives the two new codes instead of `longestRunMin` |
| A48 | Pace tests and the comment start at VDOT 27, the lowest a training block uses |
| B17 | `validatePlan` also reports: sessions of a full week longer than its km (by more than 1 km; time plans exempt), an E run under 30 min where 7.3 asks for it, an E run longer than the long run the week allows, an I rep over 5 min in a session the app sizes, a session outside its week's days. No generated plan may trip them: `sweep` with 3 seeds and the wide grids decide |
| A78 | `sameRun` uses `endedAt` when it is known, else start + duration |
| B24 | `chooseRun` writes the swapped-out run as `sessionId: null, freeRun: false`. Only a tap on the tied run sets `freeRun` |
| A79 | `keepAnswers`: an added run that is the same run as a deleted one takes its `sessionId` and `freeRun` |

- [ ] Red tests, then fixes. `runsOnScreens`: "a second run opens the choice again…" turns green in Task 6.
- [ ] Commit `fix(core): accept VDOT 30.0 and say why a longest run is refused`, `feat(core): check every rule of a plan`, `fix(core): keep the runner's answer when a run is rewritten`.

---

### Task 4: Database and account function

**Files:** create `supabase/migrations/<time>_value_checks.sql`; `supabase/functions/delete-account/index.ts`; `supabase/tests/limits.test.sql`, `supabase/functions/tests/api-limits.test.ts`; generated `database.types.ts`; `vdotApi.ts`, `planApi.ts`.

The migration (load the Postgres best-practices skill first):

| Id | Change |
| --- | --- |
| A72 | New checks: `results.distance_m`, `run_logs.distance_m` and `plans` km `< 'Infinity'` (refuses NaN too, which Postgres sorts above it); `vdot_history.vdot < 1000`; `profiles.weight_kg < 1000`; `isfinite` on `run_logs.run_date`, `run_logs.started_at`, `results.result_date`, `planned_sessions.session_date` |
| A73 | `create_plan` refuses with 22023, before it archives: `p_input` not an object, `p_weeks` not a non-empty array of objects, a session whose `steps` is not a non-empty array, a km that is not finite. `security definer` and `search_path` repeated |
| A70 | Unique index on `results (user_id, distance_m, duration_s, result_date, source, bad_conditions)`; the index on `vdot_history (result_id)` becomes unique |
| A50 | `vdot_history.applied_on date`, null for old rows |
| A78 | `run_logs.ended_at timestamptz`, null for old rows |

App and function side:

- `saveVdot`: on 23505 read the stored row again and go on; the entry is written with `applied_on` = the runner's day. `correctVdot`: on 23505 the entry points to the stored result with those values.
- `loadPlanData`: `appliedOn = applied_on ?? toIsoDate(applied_at)`, newest first by `applied_at`, then `id`.
- `delete-account` answers 503 when Auth fails for another reason than a bad token (report section 6).

- [ ] Red tests: the 6 of `limits.test.sql`, "the same first result saved twice at once", one test per refused `create_plan` body with the old plan still active, one for two time zones.
- [ ] Migration, `gen:types`, app side. All four suites green on a freshly reset **test** stack; do not reset the owner's local data without asking.
- [ ] The app version on phones today must keep working on the migrated database: check its inserts and updates (`git show 5c688a1:apps/mobile/src/data/vdotApi.ts`, `planApi.ts`, `runsApi.ts`) against the new indexes, columns and checks, and say so in the report.
- [ ] Add to `docs/release.md`: before the push, two read-only queries that must return no row (duplicate results, values the new checks refuse).
- [ ] Commit `feat(db): refuse impossible values and repeated results`, `fix(functions): answer 503 when sign-in is down`.

---

### Task 5: Requests, loading and sign-out

**Files:** `src/auth/{supabase,auth,SessionProvider}.ts(x)`, `src/data/{PlanDataProvider,failure,healthConnection}.ts(x)`; tests beside them.

**Produces:** `REQUEST_TIMEOUT_MS = 15_000` in `src/auth/supabase.ts`; `reload()` unchanged for its callers.

| Id | Fix |
| --- | --- |
| A27 | One `fetch` for the client: aborts after 15 s. PostgREST then reports status 0, which the app already treats as a missing answer |
| A74 | The same `fetch`: a 401 on a data request while a session is stored refreshes the token once and repeats the request once |
| A26 | A load gives up after 15 s in all. After a failed refresh, "Thử lại" refreshes again when the network is back, without the 60 s wait. **Spike first:** find the public call that passes the cooldown of auth-js 2.120; no change inside `node_modules` |
| A29 | A failed reload keeps the loaded data of the same account; only a first load shows the error |
| A32a | Back in front after 5 min or more: `reload()`. Forms keep what was typed |
| A30 | `signOut` removes the stored session and tells `SessionProvider` at once; the client's own sign-out follows and cannot bring the session back |
| A22 | Sign-in: status 0 or none is `network`; 5xx is `failed` and is reported |
| A68 | A write refused with 23503 asks Auth for the user; `user_not_found` signs out with an alert "Tài khoản này không còn tồn tại, nên bạn đã được đăng xuất." |
| A75 | An unreadable stored session or Health connection counts as none and is removed |

- [ ] Red tests with fake timers and a hanging, a refusing and an expired-token server; then the fixes.
- [ ] On the simulator with the local stack stopped, slowed and restarted: first error within 15 s, first retry loads, sign-out under 1 s.
- [ ] Commit `fix(mobile): stop waiting for a server that does not answer`, `fix(mobile): keep loaded data when a reload fails`, `fix(mobile): sign out at once without a network`.

---

### Task 6: Runs and Apple Health

**Files:** `src/data/{runsApi,healthSync,HealthSyncProvider,health}.ts(x)`, `modules/health-runs`, `screens/{run,session,apple-health,today}`; tests beside them.

| Id | Fix |
| --- | --- |
| A31 | `deleteRuns` sends groups of 100 ids |
| A71 | `loadRuns` reads pages of 1,000 until a page is short, ordered by `started_at`, then `health_uuid` |
| A32c | `linkRuns` updates the stored row by its id, the released run first; no row answered means the run is gone: `failed`, and the data loads again. It never inserts |
| A79 | `syncHealth` stores the answers of `keepAnswers` before it deletes the old rows |
| A78 | The native module returns the workout's end; `toSyncedRuns` and `toRow` carry it |
| A33 | A return to the front during a sync asks for one more sync when it ends |
| A76 | The follow-up sync uses the plan of the latest render |
| A80 | A read of everything that finds no run is kept on the connection (`empty: true`); the hint then shows even when runs are stored |
| A12 | The hint names the first day of the plan (text in Task 8) |
| B25 | After race day Today and Apple Health say why no new run comes (text in Task 8) |
| B7 | A run tied to an earlier plan: Run says so and its row opens nothing; Session, Today and Plan treat it alike |
| B23 | Today and Session write km and time with the function of the Run screen: seconds, two decimals |

- [ ] Red tests (`api-limits`, `runsOnScreens`, new ones for sync), then the fixes. `runsOnScreens` is green.
- [ ] Native build; sync on a simulator with sample workouts, one of them paused.
- [ ] Commit `fix(mobile): sync any number of runs`, `fix(mobile): say the same about a run on every screen`.

---

### Task 7: From a result to a saved plan

**Files:** `screens/{pace,sign-in,create-plan,runner-profile,plan-generating,plan-review,new-result,personal-info}`, `src/data/{planDraft,pendingResult,planApi}.ts`, `src/hooks/{useSave,useFormState}.ts`, `src/app/+not-found.tsx`; tests beside them.

| Id | Fix |
| --- | --- |
| A1, B5 | `onCalculate` stores the pending result, an edit clears it. "Tạo giáo án" opens sign-in with `next=create-plan`; only that parameter leads on to create-plan |
| A36 | Signed out, Pace has a row "Đã có tài khoản? Đăng nhập" |
| A34 | D7, on the goal step whenever there is an active plan |
| A35 | The goal step says which VDOT is used when a typed result is not (text in Task 8) |
| A28 | A plan save without an answer reloads when the runner leaves the review |
| A67, B19 | After a save without an answer, saving another result first removes the one that was tried, if it was stored (`saveVdot({ …, tried })`) |
| B18 | Trying to save personal data drops the personal fields of the draft, confirmed or not |
| A32b | `saveProfile` sends only the fields that differ from the loaded profile |
| A37 | "Tính" stays the last button of new-result, off while a proposal shows; the proposal's buttons stand above it, each with its own key |
| B20 | "Tiếp tục" that finds an error renders again and shows it |
| B21 | A plan that became too late goes back to the one existing goal step (`dismissTo`) |
| A5 | `readProfile` checks the minimum km as soon as the km field is valid, whatever the longest run says |
| A51 | The name is cut at 100 characters as the database counts them (`Array.from`) |
| A52 | `initialValues` accepts only one text that is a real ISO day |
| A53 | No estimate for minutes outside 20–300 |
| A84 | Backspace on a colon removes the digit before it |
| A69 | "Để sau" is off while signing in |
| A82 | Without a screen below, create-plan and new-result show "Đóng", which goes to Today or Pace |
| A83 | `+not-found.tsx`: "Không tìm thấy trang" with "Đóng" |
| B26 | Plan scrolls to the current week again when the current week changes |
| S6 | D8 |

- [ ] Red tests exist in `planDraftWalk` and `hostileInput`; add the rest. Then the fixes, A1 first and in its own commit: `fix(mobile): start a plan from the result the Pace tab shows`.
- [ ] `planDraftWalk` with 3 seeds is green (run the seeds at the same time).
- [ ] Commit the rest: `fix(mobile): keep one result and one plan after a lost answer`, `fix(mobile): show returning runners where to sign in`, `fix(mobile): accept only real values in forms and links`.

---

### Task 8: Texts

**Files:** `src/i18n/vi.ts`, `src/content/pages.ts`, the logic files that choose a text, the flows in `.maestro` that look for one.

| Id | Key or place | New text |
| --- | --- | --- |
| A6 | `errors.vdotOutOfRange` | PacePlan chưa hỗ trợ thành tích này. Nếu cự ly và thời gian đã đúng, hãy thử lại khi có kết quả nhanh hơn. (above VDOT 85: PacePlan chưa hỗ trợ thành tích này. Hãy kiểm tra lại cự ly và thời gian.) |
| A7 | `pace.resultRange` | Nhập kết quả một giải hoặc một lần chạy hết sức, từ {{minKm}} km đến {{maxKm}} km, để tính pace tập. |
| A8 | title of the table, result not applied | Pace theo kết quả này (VDOT {{vdot}}), chưa áp dụng |
| A9 | `newResult.tooSoon` | Cần tập với pace hiện tại ít nhất {{weeks}} tuần, nên kết quả này chưa được lưu. Hãy nhập lại từ {{date}}. |
| A10 | `session.enterResult` | Nhập kết quả giải |
| A11, A34 | `profileTab.newPlanNote`, goal step | Khi bạn lưu giáo án mới, nó sẽ thay giáo án hiện tại. Giáo án cũ hiện chưa xem lại được. |
| A35 | goal step | Giáo án dùng VDOT {{vdot}} đã lưu, không dùng kết quả vừa nhập. Muốn đổi, hãy vào Pace > Nhập kết quả mới. |
| A12 | `appleHealth.noRuns` | Chưa thấy buổi chạy nào từ {{date}}, ngày đầu giáo án. Nếu bạn đã chạy từ ngày đó, hãy kiểm tra Cài đặt > Quyền riêng tư & Bảo mật > Sức khỏe > PacePlan và bật tất cả các mục. |
| A80 | hint, runs stored but a full read finds none | Lần đồng bộ này không thấy buổi chạy nào trong Apple Health. Hãy kiểm tra Cài đặt > Quyền riêng tư & Bảo mật > Sức khỏe > PacePlan. |
| B25 | Today, Apple Health | Giáo án đã kết thúc. Buổi chạy mới sẽ được đồng bộ khi bạn tạo giáo án mới. |
| A14 | under the run list; Run screen | Chạm vào buổi chạy bạn muốn tính cho bài tập này. / Chưa ghép. Mở bài tập để ghép. |
| B7 | Run screen | Đã ghép với một bài tập của giáo án trước |
| A15 | `goal.conservative` | Mục tiêu vừa sức, có thể hơi dễ |
| A16 | `warning.mOverCap` | Có buổi chạy pace marathon dài hơn 110 phút, đúng như sách in cho giáo án này. |
| A17 | `plans.basic.description`; `reason.fallback` | Tập theo phút, giai đoạn đầu xen kẽ chạy và đi bộ. / Các giáo án khác cần chạy từ 5 buổi mỗi tuần hoặc chạy đều lâu hơn |
| A18 | goal-time errors | Digits missing: Nhập đủ giờ, phút và giây, ví dụ {{example}}. Out of range: Thời gian mục tiêu phải từ {{min}} đến {{max}}, ví dụ {{example}}. Example: 14500 thành 1:45:00 (HM), 43000 thành 4:30:00 (FM); `min` is the time at VDOT 85 |
| A19 | `errors.hmKmTooLow`, `fmKmTooLow` | Giáo án half marathon (marathon) cần bạn đang chạy ít nhất {{km}} km mỗi tuần. Hãy tăng dần số km rồi quay lại tạo giáo án. |
| A4 | two new errors | Quãng đường ước tính của buổi này dưới {{minKm}} km. Cần một buổi chạy dài ít nhất {{minKm}} km trong 6 tuần qua. / Quãng đường ước tính của buổi này trên {{maxKm}} km. Hãy kiểm tra lại số phút. |
| A13 | `session.repeat`, `spokenRepeat` | Chạy tổng cộng {{times}} lượt / Chạy tổng cộng {{times}} lượt, mỗi lượt gồm {{lines}} dòng tiếp theo |
| A54 | `zones.I.purpose`; help | Luyện VO2max, mỗi lần thường 3–5 phút. / I là các đoạn nhanh, thường 3–5 phút |
| A55 | `zones.T.purpose`, `zones.M.purpose` | Giúp giữ tốc độ khá nhanh được lâu hơn. Nặng nhưng vẫn kiểm soát được. / Làm quen với tốc độ ngày đua marathon. |
| A57 | one word each | Planned = "bài tập", run = "buổi chạy": Bài tiếp theo, Buổi chạy hôm nay, Buổi chạy trong ngày, Đã ghép với bài này, screen title Bài tập, Không có bài tập trong ngày này, Lời khuyên cho bài này |
| A58 | `session.optional` | Có thể bỏ qua |
| A59 | generating, review, plan summary | {{weeks}} tuần lịch |
| A60 | the three "tuần cuối" descriptions | add: Các tuần trước đó chỉ chạy nhẹ. |
| A62 | a change between equal numbers | VDOT không đổi: {{to}} |
| A63 | `appleHealth.range` | Nếu iOS hỏi khoảng thời gian, hãy chọn toàn bộ dữ liệu. PacePlan vẫn chỉ đọc các buổi chạy từ ngày đầu giáo án. |
| A78 | consent and privacy | add "giờ kết thúc" to the list of what is read |
| A21 | method page | Giáo án "Hai buổi chính mỗi tuần" và "Chu kỳ 4 tuần" bắt đầu với pace chậm hơn một chút rồi tăng dần. |
| A25 | help page | Vì sao có tuần trong giáo án pace chậm hơn so với tab Pace? |
| A56 | method page | M (Marathon): làm quen với tốc độ ngày đua marathon, … |
| A23 | privacy, Sentry | names the error text, the app version and the state of the phone (free memory, battery, orientation, heat) |
| A92 | privacy, Expo | Khi mở và khi quay lại sau ít nhất một giờ, ứng dụng hỏi Expo xem có bản cập nhật không. |
| A24 | privacy | `updated` = the day of the commit |
| A2 | privacy | New section "Lưu trong bao lâu": account data until the account is deleted, plans replaced by newer ones included; Sentry, PostHog and Expo with their times; the providers must protect the data to the same standard. D9 |
| A65 | `apps/mobile/scripts/site.mjs` | also builds the health page; terms link to it |

- [ ] `texts.test.ts` first: the red facts, plus the new parameters. Then the texts.
- [ ] Show the owner the A2 wording; commit it only after their OK.
- [ ] Look at each changed text on the simulator at normal and largest size: nothing cut.
- [ ] Commit `fix(mobile): say what is wrong and what to do next`, `fix(mobile): use one word for a session and one for a run`, `docs(privacy): say how long data is kept`.

---

### Task 9: VoiceOver

**Files:** `src/i18n/spoken.logic.ts` (new, pure), `components/{StatusView,ChipGroup,TextField,SessionCard,ZoneTable}`, the screens named below.

**Produces:** `spokenText(text: string, t: TFunction): string`: a dash between numbers or times becomes "đến", `45,0 → 47,0` becomes "từ 45,0 lên 47,0" ("xuống" when lower), `25:30` becomes "25 phút 30 giây", `12/40 km` becomes "12 trên 40 km", `%` becomes "phần trăm"; zero seconds are not spoken.

| Id | Fix |
| --- | --- |
| A20, B11 | Every label that holds such a text goes through `spokenText`: session header, new-result title and announcement, VDOT history, goal row, week header, zone purposes, advice |
| A38 | `StatusView` and the status rows of Profile and Apple Health announce a failed load |
| A40 | Announced: sync ended with its time or its hint, "Đang đăng nhập…", "Có bản mới" |
| A39 | `ChipOption.spoken?`: "Half marathon", "Marathon" |
| A87 | The advice note says "đang đóng" / "đang mở" as its value |
| A88 | "Thông tin thêm" is a header |
| A89 | `TextField` takes `textContentType` and `autoComplete`; name and birth year set them |

- [ ] Red tests: `sessionCardAllPlans` "never spoken with 0 giây"; new table test for `spokenText`; announcements. Then the fixes.
- [ ] Read the accessibility tree of the changed screens on the simulator. By ear on a real iPhone stays with the owner.
- [ ] Commit `fix(mobile): speak ranges, changes and results in words`.

---

### Task 10: Look and layout

**Files:** `SessionCard`, `DayRow`, `WeekStrip`, `ListRow`, `ActionBar` styles, `app/(tabs)/_layout.tsx`, `docs/design-system/pace-plan/UI-RULES.md`. Load the `ui-ux-pro-max` skill first.

| Id | Fix |
| --- | --- |
| B9 | `easyKm` counts a timed step by its time at the middle of the E pace, even when it has a distance |
| B10 | `groupSteps` folds only between the first and the last fast step, so a warm-up or cool-down keeps its own title |
| A91 | Plan rows show the `ZoneBadge` of the week strip instead of the bare color bar |
| S8 | The race has a checkered flag in the strip and the plan row |
| A85 | Rows stack when the screen is narrower than 360 pt or text is 1.3 or larger |
| A86 | Below 360 pt the strip has no inner side padding, and the day circle is never wider than its cell. Seven days cannot each be 44 pt wide inside the margins there: UI-RULES gets that exception |
| S3 | iOS 18: the tab bar has the surface color |
| S4 | iOS 18: a background under the status bar on screens that scroll |
| S5 | iPhone SE, largest text: a focused field and its hint scroll clear of the buttons |

- [ ] Red tests for B9 and B10 exist in `sessionCardAllPlans`; it is now all green.
- [ ] Screenshots before and after: iPhone SE at the largest text, iPhone 18 Pro, an iOS 18 simulator, 320 pt (Display Zoom).
- [ ] Commit `fix(mobile): title every warm-up and cool-down`, `fix(mobile): show zone letters and the race in the week`, `fix(mobile): fit small screens and iOS 18`.

---

### Task 11: Documents and tooling

| Id | Fix |
| --- | --- |
| A49 | Spec 7.3–7.5 state the rules that only the code had; the strides comment of `FM_CYCLE4` and the two HM limits that never bind are corrected |
| B27 | Spec 5, 6, 7.6, 10 and UI-RULES say what the app does; decisions replaced later are marked in their plans. B49 stays a question |
| A92 | `docs/release.md`: when the app asks Expo, and that Today offers the restart |
| A93 | `supabase/cloud/supabase/config.jsonc` uses `auth.email.enabled: false`; `config diff` shows no change |
| A94 | Root `package.json`: `"engines": { "node": "22.x" }`, so npm warns |
| A90 | `app.json`: `CFBundleDevelopmentRegion` and `CFBundleLocalizations` are `vi` (D6) |

- [ ] Commit `docs: bring the spec in line with the app`, `chore: declare Vietnamese and Node 22`.

---

### Task 12: Final check

- [ ] All suites, typecheck, lint, site build. The former 46 red tests are green; none was removed or loosened (compare each red file with its version before Task 1 and explain every changed assertion).
- [ ] The E2E flows and the `.maestro/qa` flows on a fresh native build.
- [ ] A review of each PR's whole diff by a reviewer who did not write it.
- [ ] Load run at 50 at once again (open, save, sync): p95 at most 500 ms, 0 errors.
- [ ] A table for the owner: each id, fixed or not, and the test that proves it.

## Not in this plan

- The answers to the open questions: `2026-12-21-test-question-decisions.md`.
- The seven rejected findings: A61, A64, A77, A81, B12, B13, B22.
- Deploying the changed `delete-account` function to the cloud, the store build and the check on a real iPhone: the owner starts them.

## Built differently

- **D2, "too big" check:** the half marathon's fit check and the 110% limit of Basic's long runs keep the old way of counting km too, not only the marathon's check.
- **Week km:** a 5-week cycle week that the app sizes may pass its km by 1.5 km, and a marathon calendar week that holds sessions of the next book week by 4 km (5-week cycle: 7 km). The plan check allows these [CHOSEN, not confirmed by the owner].
- **D8:** the phone also keeps a calculator result that is not saved yet, so that it survives when iOS closes the app.
- **A3:** the floor of T applies to the 10% limit, not to the whole reps that fit in it.
- **A29:** after a confirmed save, a failed reload shows the load error with "Thử lại". Other failed reloads keep the old data on screen, as planned.
- **A2:** the sentence that the providers must protect the data at an equal level is not published in this version.
- **B49** is no longer a question: question 29 of `2026-12-21-test-question-decisions.md` answers it.
