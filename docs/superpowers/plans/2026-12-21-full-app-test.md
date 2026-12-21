# Full App Test Implementation Plan

**Status:** run 2026-12-21. Its findings are fixed in `2026-12-21-fix-test-findings.md`; its questions are answered in `2026-12-21-test-question-decisions.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** find every defect a runner could meet in PacePlan (functions, UI, UX, texts, performance, load), with proof for each, and leave tests behind for what can break again.

**Architecture:** three kinds of work. (1) Permanent tests where today's suites are blind: random runner profiles, hostile input, odd days and time zones, limits of the API, two requests at once. (2) One-off measurements on the local stack and on simulators: load, speed, memory, screenshots. (3) A checklist the owner runs on a real iPhone, because a simulator cannot answer it. Testing and fixing are separate: this plan reports defects, the owner picks which to fix.

**Tech Stack:** Vitest, jest-expo, pgTAP, Maestro 2.14, `xcrun simctl` / `xctrace`, Node scripts, local Supabase in Docker. No new dependency.

**Spec:** `docs/spec.md` (7.1–7.6, 7.10, 8, 10), `docs/design-system/pace-plan/UI-RULES.md` section 5, `docs/release.md`.

## Baseline (2026-12-21, develop at 5c688a1)

| Check | Result |
| --- | --- |
| Core tests | 659 pass |
| Mobile tests | 837 pass; 98.8% of lines, 96.0% of branches |
| Database tests | 65 pass |
| Type check, lint | pass |
| Not run yet | E2E flows, `test:functions`, anything on a real phone since HealthKit (10 open boxes in `docs/release.md`) |

High coverage means the known cases are covered. The defects left are in inputs nobody listed, in the real server and device, and in what a person sees.

## Already found while planning

| # | Finding | Severity (proposed) |
| --- | --- | --- |
| F1 | An HM plan can break its own rule `sessionsOverWeek`: the hard sessions of a full week are up to 0.9 km longer than the week. 62 of 83,700 profiles, all with VDOT 80 or 85 and 31–40 km a week. FM hides such a plan; HM has no such step | Low: no real runner has this profile |
| F2 | "Phương pháp tập" cannot be opened when signed out: "Giới thiệu" links five pages, not this one. Spec section 6 says reading pages open without login | Low |

Suspected, to be proven by the task named: a delete of about 200 runs or more may be refused because all ids travel in the URL, and the sync would then fail every time (Task 4); more than 1000 runs in one plan would silently lose the newest, as the API returns at most 1000 rows (Task 4); the Plan screen draws all 26 weeks at once (Task 8).

## Global Constraints

- **Local only.** No load, no test account and no test data on the cloud project: real testers use it.
- Never run `supabase db reset`: the local database holds 12 users, 9 plans and 146 runs. Back it up before Tasks 4 and 5. Test users are `qa-…@test.local`; delete only those.
- No change to the schema, RLS, training rules or app behaviour in this plan. A failing test of a real defect is reported, never weakened, skipped or deleted.
- Training questions go to the owner. The book wins over our own rules.
- Slow work runs as independent parts at the same time; a measuring script ends in about a minute. Load tests and speed measurements run **alone**, because other work would falsify them. At most 2 simulators at once (19 GB of memory, Docker holds 9).
- Use simulators created for this plan (`qa-…`), not the ones already booted. Stop only what this plan started.
- The repo is public: findings with security impact and all raw results go to `.superpowers/qa/` (gitignored), not to `docs/`.
- No commit or push without the owner's word; then small English commits with no co-author line.
- Before done: `npm test`, `npm run typecheck`, `npm run lint`, `npm run test:db`, `npm run test:functions` pass, or each failure is a listed finding.

## Severity

| Level | Meaning | Example |
| --- | --- | --- |
| P0 | Data lost or shown to another account; crash on a main path; wrong pace | Runner A sees B's plan |
| P1 | A main step cannot be finished, or a plan breaks a book rule for a realistic runner | Sync fails for ever |
| P2 | Works, but confuses, clips, or is slow | Text cut at large font |
| P3 | Cosmetic, or only for unrealistic input | F1 |

Each finding: id, level, where, steps, expected (with the spec line), actual, proof (test name, screenshot or numbers).

## Review Focus

1. A runner deletes an app's data in Apple Health (many runs at once): the sync finishes and the runs leave PacePlan. → Task 4
2. "Lưu giáo án" on two phones at once: one active plan, none lost, a clear message or a success on both. → Task 4
3. A runner travels, or opens the app on 31 December, race day, or the day after: the right day, week and paces. → Task 2
4. The largest text size on the smallest phone: every button can be read and reached on every screen. → Task 6
5. The network drops in the middle of create-plan, sync or delete account: nothing is doubled or lost, and the retry works. → Tasks 3 and 7

---

### Task 1: Core under random runner profiles

**Files:** Create `packages/core/test/plan/sweep.test.ts`

**Interfaces:** Consumes `generatePlan`, `suggestFmPlan`, `validatePlan`, `validatePlanInput`, `pacesForVdot`, `vdotUpdate`, `newRuns`, `addDays`, `sessionKm` from `../../src/index`. Env `SWEEP_N` (default 2000 profiles, about 4 s) and `SWEEP_SEED` (default 1), so a failure can be repeated.

- [ ] **Step 1: Seeded generator** `profile(rnd: () => number): PlanInput`: HM and FM; start day any of 800 days; race any day 84–182 days out; km 10–200 (HM) or 20–200 (FM) with decimals; longest run 5–50 km and at most the weekly km; runs 3–7 or 3–6; any long-run day; VDOT 30.0–85.0 by 0.1; every fast-workout and consistency answer. Every profile must satisfy `validatePlanInput(p)` equal to `[]`.
- [ ] **Step 2: Tests,** each collecting up to 20 failing profiles as JSON:
  - `'every offered plan is valid'`: `validatePlan(plan, input)` is `[]`. HM: `generatePlan`. FM: every plan `suggestFmPlan` offers, and `default` is among them.
  - `'every plan is whole'`: last session is the race on `raceDate`; one session a day; none before `today`; weeks contiguous; no `NaN`, zero or negative distance or duration in any step; no full week without a session, Basic exempt.
  - `'is deterministic and does not change its input'`: two calls give equal plans; the input is deep-equal to its copy.
  - `'paces are ordered at every VDOT'`: for 30.0 to 85.0 by 0.1, `R < I < T < M < E.fast < E.slow`, and no zone gets slower when VDOT rises.
  - `'a VDOT update never breaks 7.5'`: 5000 random `vdotUpdate` calls: a raise is at most 2.0 and at least 21 days after the last; bad conditions never lower.
  - `'newRuns is idempotent'`: 500 random run lists with overlaps: `newRuns(newRuns([], x), x)` is `[]`.
- [ ] **Step 3: Run** `npm test --workspace packages/core -- sweep`. Expected: pass, or a finding. F1 is expected to appear in some seeds: record it, keep the assertion, and mark the VDOT ≥ 80 case only if the owner accepts F1.
- [ ] **Step 4: Deep run,** six at once, about a minute: `mkdir -p .superpowers/qa; for s in 1 2 3 4 5 6; do SWEEP_SEED=$s SWEEP_N=20000 npm test --workspace packages/core -- sweep > .superpowers/qa/sweep-$s.log 2>&1 & done; wait`. Set the test timeout to 120 s. Expected: 120,000 profiles, every failure listed with its profile.
- [ ] **Step 5: Numbers against their sources.** Compare the pace of all five zones with `test/fixtures/daniels-table-5-2.json` and `vdoto2.json` and record the largest error per zone. Expected: at most 2 s/km. Then print one plan of each kind (HM, six FM) for a realistic runner to `.superpowers/qa/plans.md` for the owner to read against the book.

### Task 2: Days, time zones and hostile input in the app

**Files:** Create `apps/mobile/src/__tests__/days.test.tsx`, `apps/mobile/src/__tests__/hostileInput.test.tsx`; Modify `apps/mobile/jest.global-setup.ts` (`process.env.TZ = process.env.QA_TZ ?? 'Asia/Ho_Chi_Minh'`)

- [ ] **Step 1: `days.test.tsx`,** with `jest.useFakeTimers({ now })` and the real Today, Plan and session screens on a 26-week plan across New Year: each weekday; day before the plan; first day; 31 December and 1 January; race day; the day after. Assert the day title, "Tuần N", the current-week mark, and no `undefined`, `NaN` or `{{` in any text on screen.
- [ ] **Step 2: Time zones,** three at once: `QA_TZ=America/New_York`, `QA_TZ=Pacific/Kiritimati`, `QA_TZ=Europe/London`, each `npm test --workspace apps/mobile -- days isoDate health planWeeks`. Expected: pass, daylight-saving changes included. A test that only assumes +07 in its own data is a test problem, not a finding: note it as such.
- [ ] **Step 3: `hostileInput.test.tsx`** on the real forms. No throw, and either an error text or a valid value, for: empty; spaces; `0`; `-5`; `1e9`; `٣٠` (Arabic digits); `21,0975`; `21.0975`; `21,,5`; pasted `1 giờ 45`; 10,000 characters; emoji and combined Vietnamese marks in the name; a name of 100 emoji (the app cuts at 100 UTF-16 units, the database counts characters); weight `62,55`; birth year `0000`.
- [ ] **Step 4: Boundaries,** both sides of each: race 83/84/182/183 days out; VDOT just under and at 30 and 85; distance 1.499/1.5/42.195/42.196 km; time 3:29/3:30/6:00:00/6:00:01; longest run equal to the weekly km; result 42/43 and 84/85 days old.
- [ ] **Step 5: Run** the two files, then the whole mobile suite. Expected: pass, or findings.

### Task 3: Texts

**Files:** Create `apps/mobile/src/i18n/__tests__/texts.test.ts`

- [ ] **Step 1: Automatic rules** over every string of `vi.ts` and `PAGES` (licenses left out): no leading, trailing or double space; Unicode NFC; no `[chưa điền]`; no straight three dots; every `{{param}}` used by a caller; no key of `vi.ts` that no source file uses (list the keys built from a variable in the test).
- [ ] **Step 2: Facts.** Assert that numbers in texts equal their constants: 3 weeks and 2 points (`VDOT_UPDATE`), 6 and 12 weeks (`RESULT_AGE`), 2 h 30 min and 2 h long runs, "3–5 phút" for I, "10–20 giây" strides against the 15 s the HM plan uses.
- [ ] **Step 3: Read every text by eye** and give each doubtful one a line in the report with a proposed wording. Check: tone and "bạn" throughout; the same word for the same thing (buổi / bài, giáo án, pace, "Threshold" and "Ngưỡng"); errors say what to do; nothing blames the runner; terms, privacy and health pages match what the app does (Apple Health fields, Sentry, PostHog, Expo, deletion); no sentence from the book. Already noted for the owner: `errors.signInNetwork` and `errors.saveNetwork` are the same text twice; `hmKmTooLow` and `fmKmTooLow` too; the two copies the owner has not seen in the Plan 5 journal.
- [ ] **Step 4: Failure wording.** For each write (sign in, save plan, update VDOT, personal info, link a run, sync, delete account) list the text shown with no network and with a server error. Expected: a text exists, it is true, and a retry is possible.

### Task 4: The real API and database

**Files:** Create `supabase/functions/tests/api-limits.test.ts`, `supabase/tests/limits.test.sql`. Move `accessToken` and the env reading out of `delete-account.test.ts` into `supabase/functions/tests/local.ts` (`env: Record<string, string>`, `admin`, `accessToken(userId: string): string`, `qaUser(): Promise<{ id: string; db: SupabaseClient; token: string }>`) and use it in both.

- [ ] **Step 1: Back up:** `npx supabase db dump --local --data-only -f .superpowers/qa/local-before.sql`. Expected: a file with rows for `auth.users` and `run_logs`. If `auth` is missing from it, dump that schema too.
- [ ] **Step 2: `api-limits.test.ts`,** same requests as `runsApi.ts` and `planApi.ts`:
  - delete 100, 182, 250 and 400 runs with `.in('health_uuid', ids)`: status 204 and no rows left (Review Focus 1);
  - upsert 200 and 1000 runs in one request, then the same again: no error, no double;
  - read 1001 runs from one day on: 1001 rows come back, the newest included;
  - `create_plan` with the largest plan the app makes (183 sessions, about 35 kB, since HM allows 7 runs a week): saved and read back equal;
  - 10 `create_plan` calls at once for one user: exactly 1 active plan, every plan has all its sessions, and record what the losers get (Review Focus 2);
  - the same first result saved twice at once through the steps of `saveVdot`: record whether two VDOT entries appear;
  - `delete-account` twice at once, and during a running upsert: no row of the user remains in any table.
- [ ] **Step 3: Attack as another user,** real HTTP: read, update, delete and upsert B's rows in all six tables with A's token, with no token, with an expired token and with a token signed by a wrong key. Expected: no row of B seen or changed.
- [ ] **Step 4: `limits.test.sql`:** `avg_hr` 29/30/250/251; zero and negative distance and time; `free_run` with a session; plan of 400/401 sessions and just over 200,000 bytes; `NaN` and `Infinity` as `distance_m` and `vdot`. A value the checks let through is a finding, not a schema change.
- [ ] **Step 5: Run** `npm run test:db` and `npm run test:functions` at the same time only if they share no user; else one after the other. Then delete `qa-%@test.local` users and compare the row counts with those before (12 users, 9 plans, 146 runs, if the owner added none).

### Task 5: Load

**Files:** Create `.superpowers/qa/load.mjs` (one-off, not committed)

**What this can and cannot say:** it finds slow queries, missing indexes, locks and errors under pressure, and the point where the local stack breaks. It does **not** give the number of users the cloud project can take: that machine is different (decision Q1).

- [ ] **Step 1: Seed** 1000 `qa-load-…@test.local` users in the local database with one SQL script: each 1 active and 2 archived plans of real size (from `generatePlan` through `toPlanRows`), 150 runs, 5 VDOT entries. Then `analyze`.
- [ ] **Step 2: Query plans.** `explain (analyze, buffers)` as an authenticated user for the five reads of `loadPlanData`, plus the upsert and `create_plan`. Expected: an index on every one, no sequential scan of `planned_sessions` or `run_logs`, each under 20 ms.
- [ ] **Step 3: `load.mjs`** with a mix of real actions: 80% open the app (the five reads, in the app's order), 12% sync (read + 5 runs), 5% link a run, 3% save a plan. Steps of 10, 50, 100, 200 at once, 12 s each, a different user per worker. Print requests/s, p50, p95, p99 and errors by status.
- [ ] **Step 4: Run it alone,** twice, and compare. Proposed bar (Q2): at 50 at once, opening the app has p95 ≤ 500 ms and 0 errors; at 200 slower is fine, but no wrong or mixed data and full recovery within 10 s.
- [ ] **Step 5: Worst cases,** 15 s each: 50 first syncs of 200 runs at once; 50 plan saves at once; 20 account deletions while others read. Watch `pg_stat_activity` for waiting locks and connections (maximum 100).
- [ ] **Step 6: Clean up:** delete `qa-load-%@test.local`, check the counts from Task 4.

### Task 6: Every screen, by eye

**Files:** Modify `apps/mobile/scripts/e2e.mjs` (option `--device <udid>`; without it, as today). Create `apps/mobile/.maestro/qa/screens.yml` and run it by path, so `npm run e2e` still runs only the two release flows.

- [ ] **Step 1: Devices:** create `qa-se` (iPhone SE 3rd generation, iOS 18.1: smallest and oldest runtime installed) and `qa-max` (iPhone 18 Pro Max, iOS 27.0). The app allows iOS 16.4 or later; no runtime under 18.1 is installed, so older versions stay untested unless the owner has such a phone.
- [ ] **Step 2: One Release build** as in `e2e.mjs`, after `npx expo prebuild --platform ios --clean` (`ios/` is generated and may be old). Install it on both.
- [ ] **Step 3: `screens.yml`** takes a screenshot of each of the 18 screens and its states: calculator empty, result, error; sign-in; create plan (goal, profile, choice, generating, review, with warnings); Today (no plan, session, rest); Plan (start, current week, end); session (T, I with reps, race day, advice open); run; Pace; new result (raise, keep); edit; Profile; personal info; Apple Health (off, on); delete account; all seven reading pages.
- [ ] **Step 4: Run the matrix,** two simulators at once: text size normal, xxxLarge and the largest accessibility size (`xcrun simctl ui <udid> content_size`), on both phones: 6 sets.
- [ ] **Step 5: Check each picture** against UI-RULES section 5: nothing cut or overlapping, Vietnamese marks whole, buttons pinned and visible with the keyboard open, targets ≥ 44 pt, zone letter beside its color, long words and large numbers fit. Use skill `ui-ux-pro-max` only for its delivery checklist.
- [ ] **Step 6: Accessibility tree** of every screen (`inspect` of the simulator tool): each control has a name and role, each row is one phrase, no text is read twice. Then the main flow with Reduce Motion and with Increase Contrast.
- [ ] **Step 7: UX walk** as three people, writing down each hesitation: a new runner (10K in 65 min, HM), a marathoner (90 km a week, FM), and someone who types wrong and changes their mind. Count the taps from opening the app to a saved plan.

### Task 7: Whole flows on the simulator

**Files:** Create `apps/mobile/.maestro/qa/marathon.yml`, `apps/mobile/.maestro/qa/two-accounts.yml`

- [ ] **Step 1: The two release flows,** `npm run e2e --workspace apps/mobile -- --no-build --device <udid>`. Expected: both pass.
- [ ] **Step 2: `marathon.yml`:** FM, 60 km, 6 runs, plan choice, pick another plan than the suggested, back and forward, save, a second plan that replaces the first.
- [ ] **Step 3: `two-accounts.yml`:** user A makes a plan and signs out; user B signs in on the same phone. Expected: nothing of A on any screen, no draft, no connection to Apple Health.
- [ ] **Step 4: Bad network,** by hand: start and stop the local gateway container (`docker stop` / `docker start supabase_kong_pace-plan`) at each write: first plan save, VDOT update, run link, sync, delete account. Also open the app with the gateway down, and with 3 s of delay (`EXPO_PUBLIC_API_DELAY_MS=3000`, development build). Expected: a true message, a working retry, no double rows in the database (Review Focus 5).
- [ ] **Step 5: Interruptions:** background and return in each create-plan step; kill the app on the review screen; rotate; swipe back during a save; double taps on every main button; leave Today open past midnight (change the day by a fresh start, note what the open app shows).
- [ ] **Step 6: Real HealthKit on the simulator:** connect, refuse, allow later, two runs in a day, delete a run, stop and connect again.

### Task 8: Speed and memory of the app

- [ ] **Step 1: Release build on `qa-max`,** measured alone, 10 times each, median and worst: cold start to the calculator (signed out) and to Today with a 26-week plan and 180 runs. Use `xcrun xctrace record --template 'App Launch'`; if a template refuses the simulator, measure from a screen recording and say so.
- [ ] **Step 2: Heavy screens:** opening Plan with 26 weeks × 7 days, switching tabs 50 times, opening and closing 50 sessions. Record CPU and memory (`Activity Monitor`, `Leaks`). Expected: memory settles, no leak that grows with the count.
- [ ] **Step 3: Plan generation in Hermes** (on this Mac in Node: HM ≤ 1.8 ms, all FM plans ≤ 12.7 ms). Add a temporary time log around `suggestFmPlan` in a local build, read it, remove it. Expected: under 100 ms.
- [ ] **Step 4: Size:** the `.app`, the JavaScript bundle and its ten largest packages. Removing unused libraries is already deferred by the owner: record the size, do not propose it again.
- [ ] **Step 5: Bars** (Q2): cold start ≤ 2 s, a tab opens ≤ 300 ms, no scroll hitch the eye can see. Final numbers come from the owner's iPhone (Task 9); a simulator only shows what is badly wrong.

### Task 9: On a real iPhone (owner)

- [ ] **Step 1: I write** `.superpowers/qa/phone.md` in Vietnamese: short numbered steps, each with what should be seen and a box.
- [ ] **Step 2: It holds** the 10 open checks of `docs/release.md`; Google and Apple sign-in; delete account and sign in again; airplane mode in each step; VoiceOver through create-plan, Today and a session; the largest text size; sunlight and one-hand use on a run; cold start and scrolling the Plan screen; the update banner; Sentry and PostHog show no km, time, heart rate or date.
- [ ] **Step 3: The owner runs it** on the TestFlight build and sends the results. Use a second test account for the deletion, not the owner's own.

### Task 10: Report

- [ ] **Step 1:** `.superpowers/qa/report.md`: findings by level, each with its proof; the numbers of Tasks 5 and 8 against the bars; what was **not** tested and why.
- [ ] **Step 2:** For each P0 and P1 a proposed fix with its size. The owner picks; fixes are their own small PRs, test first.
- [ ] **Step 3:** Run every suite once more, two groups at once: (`npm test`, `npm run typecheck`, `npm run lint`) and (`npm run test:db`, then `npm run test:functions`). Delete the `qa-…` simulators and users, and check the local row counts.

## Order

Tasks 1, 2, 3 and 4 touch different files and can run at the same time. Then 5, alone. Then 6 and 7 on one build, then 8, alone. Task 9 can start any time after its list is written. Task 10 last.

**Stop and tell the owner at once** when a P0 appears; the rest waits for the report.

## Decisions for the owner

| | Question | Proposal |
| --- | --- | --- |
| Q1 | Load test on the cloud too? | No: local only. It is the testers' live database, and a load test could hit its limits. If you want a cloud number later, use a separate test project |
| Q2 | Are the bars right? | 50 people at once, p95 ≤ 500 ms, cold start ≤ 2 s. Far above a beta of 5–10 runners |
| Q3 | Commit the permanent tests? | Yes, on branch `test/full-app`, one commit per task after your word. No push |
| Q4 | Fix while testing? | No: report first, then you choose. Only a P0 interrupts |

## Not in this plan

Android, iPad layouts, a security audit (done 2026-12-20; Task 4 only repeats the access checks), run evaluation and the AI coach (not built), removing libraries (deferred), new features.
