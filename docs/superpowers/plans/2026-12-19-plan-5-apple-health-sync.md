# PacePlan Plan 5: Apple Health Sync Implementation Plan

**Status (2026-12-19):** Approved by the owner, with D1–D9 as proposed: our own native module (D1) and the schema change (D3). Scope set by the owner: finish activity sync first; run evaluation (spec 7.7–7.9) is a separate, later plan.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Runs recorded by any watch that writes to Apple Health appear in PacePlan by themselves, and one tap ties each run to its planned session.

**Architecture:** A small Swift Expo module reads running workouts with an anchored query. `src/data` turns them into rows of `run_logs` and runs the sync when the app opens or returns to the front. `packages/core` decides which workouts are the same run, which session a run belongs to, and how many km a week holds. Screens only show that and ask the runner.

**Tech Stack:** Expo SDK 58, Expo Modules API (Swift DSL; version 2.0 needs SDK 59), HealthKit on iOS 16.4+, Supabase, Vitest, jest-expo, Maestro.

**Spec:** `docs/spec.md` sections 5 (step 7), 6 (Today, Plan, Profile), 7.2 (archived plans), 7.6, 7.10, 8, 12. Apple rules: App Review Guideline 5.1.3 and <https://developer.apple.com/documentation/healthkit/protecting-user-privacy>.

## Found while planning

- `run_logs` exists but no app version ever wrote to it. `feel` is required there, and it has no place for a HealthKit id, a start time or a heart rate.
- **iOS never tells an app that read access was refused.** A refusal looks exactly like "no runs".
- Garmin Connect and Strava can both write the same run to Apple Health, as two workouts.
- `loadPlanData` does not load session ids; matching needs them.
- The simulator builds made by `npm run ios` and `npm run e2e` do embed entitlements, so HealthKit should work there. Task 3 proves it first.

## Decisions for the owner

| | Question | Proposal |
| --- | --- | --- |
| D1 | How to read HealthKit | Our own Expo module in `apps/mobile/modules/health-runs`, read only, with its own config plugin. Spec 4 names this skill and puts the portfolio first. Alternative: `@kingstinct/react-native-healthkit` 16.2 (fits React Native 0.88): less code, one more large dependency |
| D2 | Store average heart rate on the server | Yes, after a screen that says what is read and where it is stored. Spec 7.8 needs a 4-week average, and it survives a new phone. If no: drop `avg_hr`, and the heart-rate permission with it |
| D3 | **Schema change** (Task 2, full SQL there) | `run_logs` gets `health_uuid`, `started_at`, `avg_hr`, `free_run`; `feel` becomes optional. No table and no RLS policy changes |
| D4 | The runner's feel and "bad conditions" | Not asked in this plan. The evaluation plan decides it; the columns stay |
| D5 | Two workouts for one run | Same run when they overlap by more than half of the shorter one. A stored run stays; among new ones, keep the one with a heart rate, then the longer one [CHOSEN] |
| D6 | Several runs on a session's day | Suggest the longest one [CHOSEN]. The runner can pick another on the session screen. One run per session, as the database already says; joining split runs goes to the backlog. **Replaced (owner 2026-12-20): with several runs none is tied until the runner picks one (spec 7.6)** |
| D7 | First connection in the middle of a plan | Read runs from the plan's first day. Confirm them one by one, or all with one button. **The confirming is replaced (owner 2026-12-20): the only run of a session's day is tied by itself (spec 7.6)** |
| D8 | A run deleted in Apple Health | Deleted in PacePlan too, when Apple Health reports the deletion. A run that is only missing is never deleted: it could be a refused permission or a new phone |
| D9 | When to sync | When the app opens, when it returns to the front, and with a button. No background sync |

## Owner steps (gates)

| Gate | Needed by |
| --- | --- |
| This plan approved, with D1–D9 | Task 1 |
| D3 approved in so many words (CLAUDE.md: no schema change without asking) | Task 2 |
| A yes for each cloud step: migration, build, submit | Task 8 |
| A phone with real runs from a watch | Task 8 |
| The legal reader sees the new privacy text: heart rate and runs stored in Sydney | Task 8, before external testers get this build |

Plan 4 Task 8 (first beta) can run before or beside this plan. This plan changes native code, so it reaches testers as a new TestFlight build, never as an over-the-air update.

## Global Constraints

- iPhone only, km only, dark only, UI in Vietnamese. Short strings in `src/i18n/vi.ts`, page texts in `src/content/pages.ts`.
- Runs come from sync only; there is no manual entry (spec 7.6).
- The app reads from Apple Health and never writes to it.
- No run data (distance, time, heart rate, date, HealthKit id) in Sentry, PostHog, logs or error messages. PostHog events have no properties.
- Nothing is read or uploaded for an account that has not tapped "Kết nối" on this phone.
- Code rules of `CLAUDE.md`, "UI code structure", and `apps/mobile/AGENTS.md`. `ios/` is never edited.
- No new dependency. **All checks** = `npm test`, `npm run typecheck`, `npm run lint`. Never disable a test or lint rule.
- No commit without the owner's review, unless the owner allows it for this plan. No co-author trailer, no push.
- Branch `feat/plan-5-apple-health-sync` from `develop`. Paths are under `apps/mobile/` unless they start with `packages/`, `supabase/` or `docs/`.

## Review Focus

1. **The runner refuses access, or allows workouts but not distance.** iOS reports no error. The app must not say "synced" and stop there: it says it found no runs and where to turn access on. → Task 5.
2. **The same run arrives from Garmin and from Strava,** at once or a day apart. It counts once. → Tasks 1 and 4.
3. **The connection drops while runs are being saved.** The next sync brings them again, and none is stored twice. → Task 4.
4. **A runner connects in week 6** and 25 runs arrive. One tap confirms them all. → Task 6.
5. **A second account signs in on the same phone,** or the runner stops syncing while a sync runs. The second account gets nothing until it connects itself; a stopped sync does not switch itself on again. → Task 4.

---

## File structure

```
packages/core/src/runs.ts               # run types, duplicates, suggestions, week km
supabase/migrations/<time>_run_sync.sql
apps/mobile/
  modules/health-runs/
    expo-module.config.json  index.ts  app.plugin.js
    ios/HealthRuns.podspec  ios/HealthRunsModule.swift
  src/data/
    health.ts                           # the only import of the native module; E2E stand-in
    healthConnection.ts                 # per account, on this phone: connected, anchor, last sync
    runsApi.ts                          # reads and writes run_logs
    healthSync.ts                       # one sync, no React
    HealthSyncProvider.tsx              # when to sync, and its state
  src/screens/apple-health/             # consent, status, stop
  src/screens/today/components/RunPrompt/
  src/screens/session/components/RunList/
```

Suggested PRs: Tasks 1–2; Task 3; Tasks 4–5; Tasks 6–7; Task 8.

---

### Task 1: Spec and core rules for runs

**Files:**
- Create: `packages/core/src/runs.ts`, `packages/core/test/runs.test.ts`
- Modify: `packages/core/src/rules.ts`, `packages/core/src/index.ts`, `docs/spec.md`, the roadmap table in `docs/superpowers/plans/2026-12-11-pace-plan-roadmap-and-foundation.md`

**Interfaces (produces):**

```ts
export type SyncedRun = { uuid: string; startedAt: string; date: IsoDate; distanceM: number; durationS: number; avgHr: number | null };
/** `sessionId` null and `freeRun` false: the runner has not answered yet. */
export type RunLog = SyncedRun & { sessionId: number | null; freeRun: boolean };
export const RUN_SYNC = { sameRunOverlap: 0.5 } as const;                                        // rules.ts, [CHOSEN]
export function newRuns(stored: SyncedRun[], incoming: SyncedRun[]): SyncedRun[];
export function suggestMatches(sessionIds: Record<IsoDate, number>, runs: RunLog[]): RunLog[];   // newest first, sessionId filled in
export function chooseRun(runs: RunLog[], run: RunLog, sessionId: number): RunLog[];             // the changed rows, released one first
export function weekRunKm(weekStart: IsoDate, runs: RunLog[], raceSessionId: number | null): number;
```

`startedAt` is an ISO instant; `date` is the runner's local day of the **start**.

- [ ] **Step 1:** Edit the spec first. Section 7.6 gets D5, D6 and D8, and its "Open" line now points to the evaluation plan. Section 8 gets D7 and D9. Section 5 step 7 and section 6 get the Apple Health screen and the confirmation on Today. Section 13 gets "join split runs". In section 15 the HealthKit-id half of the schema item is ticked; HRmax stays open. In the roadmap, row 5 becomes "5. Apple Health sync" (this file) and a new row "5b. Run evaluation and feasibility" holds 7.5 (M2 rows), 7.7–7.9, the feel question and the Ch.9 table gate.
- [ ] **Step 2: Write the failing tests:**

```ts
const run = (over: Partial<RunLog> = {}): RunLog => ({
  uuid: 'a', startedAt: '2027-01-04T23:00:00.000Z', date: '2027-01-05', distanceM: 8000, durationS: 2700, avgHr: 148, sessionId: null, freeRun: false, ...over,
});
const at = (hhmm: string) => `2027-01-04T${hhmm}:00.000Z`;

describe('newRuns', () => {
  it('a stored id is not new', () => expect(newRuns([run()], [run()])).toEqual([]));
  it('a copy of a stored run from another app is not new', () =>
    expect(newRuns([run()], [run({ uuid: 'b', startedAt: at('23:01'), distanceM: 8050 })])).toEqual([]));
  it('of two new copies, the one with a heart rate stays', () => {
    const strava = run({ uuid: 'b', avgHr: null, distanceM: 8100 });
    expect(newRuns([], [strava, run()]).map((r) => r.uuid)).toEqual(['a']);
  });
  it('of two new copies without one, the longer stays', () =>
    expect(newRuns([], [run({ avgHr: null }), run({ uuid: 'b', avgHr: null, distanceM: 8100 })]).map((r) => r.uuid)).toEqual(['b']));
  it('a warm-up that ends as the main run starts is its own run', () =>
    expect(newRuns([], [run({ uuid: 'w', startedAt: at('22:45'), durationS: 900 }), run()])).toHaveLength(2));
  it('exactly half of the shorter run is still two runs', () =>
    expect(newRuns([run()], [run({ uuid: 'b', startedAt: at('23:35'), durationS: 1200 })])).toHaveLength(1));
});

describe('suggestMatches', () => {
  const ids = { '2027-01-05': 7, '2027-01-07': 9 };
  it('suggests the longest run of the day', () =>
    expect(suggestMatches(ids, [run({ uuid: 'w', distanceM: 2000 }), run()])).toEqual([run({ sessionId: 7 })]));
  it('newest first, and nothing for a day without a session', () =>
    expect(suggestMatches(ids, [run(), run({ uuid: 'r', date: '2027-01-06' }), run({ uuid: 'c', date: '2027-01-07' })]).map((r) => r.uuid)).toEqual(['c', 'a']));
  it('asks once a day: no second suggestion after a match or a "no"', () => {
    const other = run({ uuid: 'w', distanceM: 2000 });
    expect(suggestMatches(ids, [run({ sessionId: 7 }), other])).toEqual([]);
    expect(suggestMatches(ids, [run({ freeRun: true }), other])).toEqual([]);
  });
});

describe('chooseRun', () => {
  const held = run({ sessionId: 7 });
  const other = run({ uuid: 'b' });
  it('moves the session to the other run, releasing the first one first', () =>
    expect(chooseRun([held, other], other, 7)).toEqual([run({ freeRun: true }), run({ uuid: 'b', sessionId: 7 })]));
  it('choosing the matched run again releases it', () =>
    expect(chooseRun([held, other], held, 7)).toEqual([run({ freeRun: true })]));
});

describe('weekRunKm', () => {
  it('counts every run Monday to Sunday, matched or free, without the race', () => {
    const runs = [
      run({ uuid: '1', date: '2027-01-03' }), // the Sunday before
      run({ uuid: '2', date: '2027-01-04', sessionId: 1 }),
      run({ uuid: '3', date: '2027-01-06', freeRun: true, distanceM: 5240 }),
      run({ uuid: '4', date: '2027-01-10', sessionId: 99, distanceM: 21100 }),
    ];
    expect(weekRunKm('2027-01-04', runs, 99)).toBe(13.2); // one decimal
  });
});
```

- [ ] **Step 3:** `npm test --workspace packages/core`. Expected: FAIL. Implement. In `newRuns`, sort the incoming runs (heart rate first, then distance, longest first) and keep each one that matches neither a stored nor an already kept run by id or overlap. The output order does not matter.
- [ ] **Step 4:** Run again: PASS. All checks. Suggested commit: `feat(core): rules for synced runs: duplicates, matching and week km`.

### Task 2: Schema and data access (gate: D3)

**Files:**
- Create: `supabase/migrations/<time>_run_sync.sql` (with `npx supabase migration new run_sync`), `supabase/tests/run_sync.test.sql`, `src/data/runsApi.ts`, `src/data/__tests__/runsApi.test.ts`
- Modify: `src/data/planApi.ts`, `src/data/testData.ts`, `src/auth/__mocks__/supabase.ts` (add `gte`, `in`), `src/auth/database.types.ts` (generated), the hand-built `active: {…}` fixtures in the tests of `planApi`, `sessionPaces.logic`, Plan, Session and Today (they need `sessionIds`), and the `run_logs` inserts in `supabase/tests/{rls_coverage,rls_isolation,plan_writes}.test.sql` and `supabase/functions/tests/delete-account.test.ts`

**Interfaces (produces):**

```ts
// planApi.ts
export type PlanData = { /* as today */ runs: RunLog[]; active: { id: number; input: PlanInput; plan: Plan; sessionIds: Record<IsoDate, number> } | null };
// runsApi.ts
export function loadRuns(from: IsoDate): Promise<{ ok: true; runs: RunLog[] } | { ok: false; error: DataError }>;
export function addRuns(userId: string, runs: SyncedRun[]): Promise<Write>;   // a stored id is left untouched
export function linkRuns(userId: string, runs: RunLog[]): Promise<Write>;     // one request, all or nothing
export function deleteRuns(uuids: string[]): Promise<Write>;
```

- [ ] **Step 1:** The migration, exactly:

```sql
-- Runs synced from Apple Health (spec 7.6, Plan 5 D3). No app version wrote to run_logs before, so the new required
-- columns need no backfill: on a table with rows this migration fails instead of inventing values.
alter table public.run_logs
  alter column feel drop not null,
  add column health_uuid uuid not null,
  add column started_at timestamptz not null,
  add column avg_hr smallint check (avg_hr between 30 and 250),
  -- true: the runner said this run is no planned session. session_id null and free_run false: not answered yet.
  add column free_run boolean not null default false,
  add constraint run_logs_free_run_unmatched check (not free_run or session_id is null),
  add constraint run_logs_health_uuid_key unique (user_id, health_uuid);
```

- [ ] **Step 2: Write `run_sync.test.sql`** (pgTAP, acting as user A):
  - the same `health_uuid` twice for A throws `23505`; the same id for user B is accepted;
  - a row with both `free_run` and a `session_id` throws `23514`;
  - matched run 1 and free run 2 swap in **one** `insert … on conflict (user_id, health_uuid) do update`, with the released row first; the one-run-per-session index does not refuse it;
  - A cannot match a run to a session of B.
- [ ] **Step 3:** Add the new required columns to the existing fixtures. Run `npx supabase db reset`, `npm run test:db`, `npm run test:functions`, then `npm run gen:types`. Expected: all pass, and `database.types.ts` shows the new columns.
- [ ] **Step 4: Write the failing Jest tests.** `runsApi.test.ts`: `addRuns` upserts with `{ onConflict: 'user_id,health_uuid', ignoreDuplicates: true }`; `linkRuns` upserts full rows with the same `onConflict`, without `ignoreDuplicates`, and without the keys `feel`, `bad_conditions` and `notes`; each write with an empty list sends nothing and returns ok; status 0 gives `network`. `planApi.test.ts`: `sessionIds` maps dates to ids; `runs` are loaded from the plan's first day; without an active plan `runs` is `[]` and `run_logs` is not read.
- [ ] **Step 5:** Run them: FAIL. Implement: `loadPlanData` loads sessions (now with `id`) and `loadRuns(planDays(plan).first)`, ordered by `started_at`. Run again: PASS. All checks. Suggested commit: `feat: store synced runs and load them with the plan`.

### Task 3: The native module

**Files:**
- Create: `modules/health-runs/` as in the file structure, `src/data/health.ts`, `src/data/__tests__/health.test.ts`
- Modify: `app.json` (plugin `./modules/health-runs/app.plugin.js`), `jest.setup.ts` (mock the module, like Sentry)

**Interfaces (produces):**

```ts
// modules/health-runs/index.ts
export type HealthRun = { uuid: string; startMs: number; durationS: number; distanceM: number | null; avgHr: number | null };
export function isAvailable(): boolean;
export function requestAccess(): Promise<void>;   // iOS shows its sheet once; later calls return at once
export function readRuns(sinceMs: number, anchor: string | null): Promise<{ runs: HealthRun[]; deleted: string[]; anchor: string }>;
// src/data/health.ts: the same three functions, and
export function toSyncedRuns(runs: HealthRun[]): SyncedRun[];
```

Rejection codes: `ERR_HEALTH_LOCKED` (phone locked, HealthKit's `errorDatabaseInaccessible`) and `ERR_HEALTH` for the rest, with a fixed message and never HealthKit's own text.

- [ ] **Step 1:** Scaffold with `npx create-expo-module@latest --local`, name `health-runs`; delete its Android, web, view and example files. `expo-module.config.json`: `"platforms": ["apple"]`. The podspec follows `node_modules/expo-crypto/ios/ExpoCrypto.podspec` (iOS 16.4), plus `s.frameworks = 'HealthKit'`.
- [ ] **Step 2:** `app.plugin.js` sets the entitlement `com.apple.developer.healthkit: true` and `NSHealthShareUsageDescription`: "PacePlan đọc các buổi chạy của bạn (quãng đường, thời gian, nhịp tim trung bình) để đối chiếu với giáo án." No write description and no background entitlement.
- [ ] **Step 3: Prove HealthKit works on the simulator before writing more.** Implement `isAvailable` and `requestAccess` only, run `npx expo prebuild --platform ios --clean` and `npm run ios`, and call `requestAccess` from a temporary line. Expected: the iOS sheet with our text. If it fails with "Missing com.apple.developer.healthkit entitlement", stop and tell the owner: the simulator checks of Tasks 3–7 then need a signed build.
- [ ] **Step 4:** Implement `readRuns` in Swift:
  - Read types, the same in `requestAccess`: `workoutType()`, `distanceWalkingRunning`, `heartRate`.
  - `HKAnchoredObjectQuery` on workouts, no limit; predicate: activity type running **and** start date ≥ `sinceMs`. `deleted` holds the uuids of the deleted objects.
  - The anchor travels as base64 of `NSKeyedArchiver` data. One that cannot be decoded counts as no anchor: everything is read again, which is safe.
  - Distance: `workout.statistics(for: distanceWalkingRunning)?.sumQuantity()` in metres, else `nil`. Duration: `workout.duration`, which leaves pauses out.
  - Heart rate: `workout.statistics(for: heartRate)?.averageQuantity()` in count/min; when nil, an `HKStatisticsQuery` with `.discreteAverage` over the workout's start and end (other apps often save heart rate beside the workout, not in it), else `nil`. A failed heart-rate query gives `nil`, not an error.
- [ ] **Step 5: Write the failing tests for `toSyncedRuns`:**

```ts
const raw = { uuid: 'A1', startMs: new Date(2027, 0, 4, 23, 50).getTime(), durationS: 2700.6, distanceM: 8012.4, avgHr: 147.6 };
it('rounds, and keeps the local day of the start for a run past midnight', () =>
  expect(toSyncedRuns([raw])).toEqual([{ uuid: 'a1', startedAt: new Date(raw.startMs).toISOString(), date: '2027-01-04', distanceM: 8012, durationS: 2701, avgHr: 148 }]));
it.each([[{ distanceM: null }], [{ distanceM: 0.2 }], [{ durationS: 0 }]])('drops a run without km or time: %j', (over) =>
  expect(toSyncedRuns([{ ...raw, ...over }])).toEqual([]));
it.each([12, 260, null])('an impossible heart rate (%s) is left out, not the run', (avgHr) =>
  expect(toSyncedRuns([{ ...raw, avgHr }])[0].avgHr).toBeNull());
```

  The uuid is lower case because Postgres returns it that way and Swift does not; `health.ts` lower-cases `deleted` as well.
- [ ] **Step 6:** FAIL → implement → PASS. On the simulator, add two running workouts in the Health app (one with heart rate) and log the result of `readRuns` once: both arrive; a second call with the returned anchor gives none; after deleting one in Health, its uuid is in `deleted`. Remove the temporary code.
- [ ] **Step 7:** All checks and `npx expo-doctor`. Suggested commit: `feat(mobile): native module that reads runs from Apple Health`.

### Task 4: The sync

**Files:**
- Create: `src/data/healthConnection.ts`, `src/data/healthSync.ts`, `src/data/HealthSyncProvider.tsx`, and tests for the last two
- Modify: `src/app/_layout.tsx` (the provider goes inside `PlanDataProvider`), `src/monitoring/errors.ts` (area `'health'`), `src/monitoring/analytics.ts` (event `health_synced`)

**Interfaces:**
- Consumes: Task 1 `newRuns`, Task 2 `loadRuns` / `addRuns` / `deleteRuns`, Task 3 `health.ts`.
- Produces:

```ts
// healthConnection.ts: localStorage key `health:<userId>`
export type HealthConnection = { planId: number | null; anchor: string | null; syncedAt: string | null } | 'later';
export const getConnection: (userId: string) => HealthConnection | null;
export const setConnection: (userId: string, value: HealthConnection | null) => void;
// healthSync.ts
export type SyncResult = { ok: true; changed: boolean } | { ok: false; error: DataError | 'locked' };
export function syncHealth(userId: string, plan: { id: number; first: IsoDate; last: IsoDate }): Promise<SyncResult>;
// HealthSyncProvider.tsx
export const useHealthSync: () => {
  available: boolean; connection: 'none' | 'later' | 'on'; syncing: boolean;
  error: DataError | null; syncedAt: string | null;
  connect: () => Promise<void>; later: () => void; stop: () => void; syncNow: () => Promise<void>;
};
```

- [ ] **Step 1: Write the failing tests for `syncHealth`,** with `health.ts` and `runsApi` mocked:
  - Reads from local midnight of `plan.first`, with the stored anchor. If the stored `planId` is another plan, the anchor is `null`: a run on a new plan's first day may have been skipped under the old one.
  - New runs after `plan.last` are dropped.
  - Nothing new and nothing deleted: no database call, the new anchor and `syncedAt` are stored, `changed` is false.
  - **A copy of a stored run** (Review Focus 2) is not sent to `addRuns`.
  - **`addRuns` fails with `network`** (Review Focus 3): the result is that error and the stored connection is unchanged. The next call reads with the old anchor and succeeds.
  - Of the deleted ids, only those in `loadRuns` go to `deleteRuns`.
  - **The connection is removed while `readRuns` is pending** (Review Focus 5): nothing is uploaded, and `getConnection` stays `null`.
  - `ERR_HEALTH_LOCKED` gives `locked` and reports nothing. Any other native error gives `failed` and one `reportFailure('health', { code: 'ERR_HEALTH' })`.
- [ ] **Step 2:** FAIL → implement → PASS. Order: read, check the connection again, `loadRuns`, `newRuns`, `addRuns`, `deleteRuns`, then store the anchor. Comment the known limit: `shortcut: if the kept copy of a run is deleted in Health, its other copy does not come back; read without the anchor if runners report it`.
- [ ] **Step 3: Write the failing tests for the provider:**
  - Not connected: opening the app and returning to the front never call `readRuns`. User B after user A is "none" even when A is connected.
  - Connected with an active plan: one sync when the data is ready and one per return to the front. Two triggers at the same time give one `readRuns`. The reload after a sync does not start another sync.
  - `changed: true` reloads the plan data once and sends `health_synced` once; `changed: false` does neither.
  - `connect()` calls `requestAccess`, stores the connection, then syncs. Without a plan it only connects; the sync starts once a plan exists.
  - `locked` shows no error; the next return to the front tries again.
- [ ] **Step 4:** FAIL → implement → PASS. All checks. Suggested commit: `feat(mobile): sync runs from Apple Health when the app opens`.

### Task 5: The Apple Health screen, its entry points and the privacy text

**Files:**
- Create: `src/screens/apple-health/{AppleHealthScreen.tsx,useAppleHealthScreen.ts,AppleHealthScreen.styles.ts}` and its test, `src/app/apple-health.tsx`
- Modify: `src/app/_layout.tsx` (signed-in routes), the Profile and Today screens and hooks with their tests, `src/i18n/vi.ts`, `src/content/pages.ts`, `PageScreen.test.tsx`

**Interfaces:** Consumes `useHealthSync()` and `usePlanData()`. Produces the route `/apple-health`.

- [ ] **Step 1: Write the failing screen tests:**
  - Not connected: the text below is on screen before any iOS sheet. "Kết nối" calls `connect`; "Để sau" stores `later` and closes.
  - Connected with runs: "Đồng bộ lần cuối: 06:52, Thứ Hai 4 tháng 1", "Đồng bộ ngay", "Ngừng đồng bộ". Stopping asks first with an `Alert`, and stored runs stay.
  - **Connected, synced, no run in this plan** (Review Focus 1): the hint below is shown instead of looking finished.
  - No plan: "Đồng bộ sẽ bắt đầu khi bạn có giáo án."
  - Profile always has the row "Apple Health" with "Chưa kết nối" or "Đã kết nối". Today shows "Kết nối Apple Health" only with an active plan and connection `none`; not after `later`. When `available` is false, neither shows.
- [ ] **Step 2:** Copy for the owner to approve with this plan:

| Where | Text |
| --- | --- |
| Title | Apple Health |
| Before connecting | PacePlan đọc các buổi chạy từ ngày đầu giáo án: quãng đường, thời gian, giờ bắt đầu và nhịp tim trung bình. Dữ liệu được lưu trên máy chủ của PacePlan tại Sydney, Úc, chỉ để đối chiếu với giáo án. PacePlan không ghi gì vào Apple Health. |
| Watches | Dùng Garmin hoặc COROS? Hãy bật ghi vào Apple Health trong ứng dụng của đồng hồ. |
| No runs found | Chưa thấy buổi chạy nào. Nếu bạn đã chạy, hãy kiểm tra Cài đặt > Quyền riêng tư & Bảo mật > Sức khỏe > PacePlan và bật tất cả các mục. |
| Stop, the question | Ngừng đồng bộ? Các buổi chạy đã lưu vẫn còn trong PacePlan. |
| Today row | Kết nối Apple Health / Tự động lấy buổi chạy từ đồng hồ |

- [ ] **Step 3:** Pages. In `privacy`: the `updated` date; "Dữ liệu chúng tôi lưu" gains "Khi bạn kết nối Apple Health: quãng đường, thời gian, giờ bắt đầu và nhịp tim trung bình của các buổi chạy trong thời gian của giáo án."; "Quyền của bạn" gains "Bạn có thể ngừng đồng bộ trong Hồ sơ bất cứ lúc nào."; the statistics section adds the two new counts (đồng bộ, ghép buổi chạy) and says that Sentry and PostHog do not receive data from Apple Health. In `help`, the answer to "Ứng dụng có lấy buổi chạy từ đồng hồ không?" becomes "Có, qua Apple Health. Kết nối trong Hồ sơ > Apple Health." Add a `PageScreen` test that the privacy page names Apple Health and "nhịp tim".
- [ ] **Step 4:** FAIL → implement → PASS. All checks, `npm run site --workspace apps/mobile -- <temp dir>`, and the UI-RULES.md checklist on the simulator at text sizes 1× and 1.5×. Suggested commit: `feat(mobile): connect Apple Health, with the privacy text`.

### Task 6: Tie runs to sessions

**Files:**
- Create: `src/data/runText.logic.ts`, `src/screens/today/components/RunPrompt/`, `src/screens/session/components/RunList/`, and tests
- Modify: the Today and Session screens and hooks with their tests, `src/i18n/vi.ts`, `src/monitoring/analytics.ts` (event `session_matched`)

**Interfaces:**
- Consumes: `suggestMatches`, `chooseRun`, `linkRuns`, `useSave` (it already handles double taps, errors and the reload).
- Produces: `runText(run: RunLog, t): { title: string; detail: string; label: string }`, for example "8,2 km · 45 phút" and "06:12 · 5:29/km · nhịp tim 148", with a spoken label. Pace = duration ÷ distance, with core's `formatPace`.

- [ ] **Step 1: Write the failing tests for Today:**
  - A run today with a session today: the card "Buổi chạy mới" shows the run and the session's date and title, with "Đúng buổi này" and "Không phải". "Đúng buổi này" calls `linkRuns` with `sessionId` set; "Không phải" with `freeRun: true`.
  - **25 unanswered runs** (Review Focus 4): the newest is shown, plus "Xác nhận cả 25 buổi", which makes one `linkRuns` call with 25 rows. With one run that button is absent.
  - A refused save shows the save error and the card stays; the retry sends `session_matched` once. "Không phải" never sends it.
  - A run on a rest day shows no card. Neither does a finished plan without unanswered runs.
- [ ] **Step 2: Write the failing tests for the session screen:**
  - The section "Buổi đã chạy" lists the day's runs; the matched one says "Đã ghép với buổi này". Tapping another run moves the match; tapping the matched one releases it. Both go through `chooseRun`.
  - A run tied to another plan's session is not listed (spec 7.2: it stays with the archived plan).
  - No runs that day: no section.
- [ ] **Step 3:** FAIL → implement → PASS. The buttons of the card are in the card: the ActionBar belongs to the screen's own action. Each row has a spoken label and the selected state.
- [ ] **Step 4:** All checks and the UI checklist on both screens. Suggested commit: `feat(mobile): confirm which session a synced run belongs to`.

### Task 7: What was run, in the week and the plan

**Files:** Modify `src/data/planWeeks.logic.ts`, `DayRow`, `WeekCard`, `WeekStrip`, the Today and Plan hooks, `src/i18n/vi.ts`, and their tests.

**Interfaces:**
- `planWeeks(plan, today, t, done?: { runs: RunLog[]; sessionIds: Record<IsoDate, number> })`. Today and Plan both pass it. Without `done`, the result is the one of today, so the existing tests stay as they are.
- `PlanWeekView` gains `done: string | null`; `PlanDayView` gains `run: string | null`.

- [ ] **Step 1: Write the failing tests:**
  - A started week with runs: `done` is "Đã chạy 24,3/40 km (61%)"; planned km is `weekSessionsKm`, run km is `weekRunKm`. A week with only the race planned, or 0 planned km (week 1 of a plan made on a Sunday): "Đã chạy 5 km", no percentage and no division by zero. A week without runs: `null`.
  - A day with a session shows its matched run's km; an unanswered run is not shown there as done. A rest day shows the km of its runs together.
  - The spoken labels include "đã chạy 8,2 km".
- [ ] **Step 2:** FAIL → implement → PASS. A done day has a checkmark symbol next to its km, so it does not rest on color alone. The week strip keeps its title "Tuần 1 · Tổng…", which the E2E flow reads, and shows `done` below the days.
- [ ] **Step 3:** All checks and the UI checklist on Today and Plan, at 1.5× too. Suggested commit: `feat(mobile): km run per day and per week`.

### Task 8: E2E, a real phone and the release

**Files:** Modify `src/data/health.ts`, `src/data/__tests__/health.test.ts`, `.maestro/main.yml`, `docs/release.md`, `docs/spec.md` (section 11 status), the roadmap row 5.

- [ ] **Step 1:** An E2E stand-in in `health.ts`, like `e2eToken`: only when `process.env.EXPO_PUBLIC_E2E === '1'` and the launch argument `e2eRunKm` is set, `requestAccess` does nothing and `readRuns` returns one run of that many km, today at 00:05, 45 minutes, with a fixed uuid. (A plan always starts on the day it is made, checked 2026-12-19, so this run is inside it.) Test first: without `EXPO_PUBLIC_E2E` the argument is ignored.
- [ ] **Step 2:** In `main.yml`, pass `e2eRunKm: "8"` at both launches. After the plan is saved: "Kết nối Apple Health" → "Kết nối" → back to Today → assert `.*Đã chạy 8.*`. Assert it again after the restart: still 8, not 16. The plan's weekday varies, so the match itself is covered by Jest, not here.
- [ ] **Step 3:** `npx expo prebuild --platform ios --clean`, then `npm run e2e`. Expected: both flows pass and no `e2e-…` user is left.
- [ ] **Step 4: The cloud, after the owner's yes for each step.** First `select count(*) from public.run_logs` on the cloud project: it must be 0. Then the migration, as in `docs/release.md`, "A new migration", before any build that needs it. Then the release workflow. Expected: a new build, not an update. EAS turns on the HealthKit capability by itself; if it asks for credentials, the owner runs `eas credentials`. If App Store Connect answers with a missing `NSHealthUpdateUsageDescription`, tell the owner before adding a write text to an app that never writes.
- [ ] **Step 5: The owner's phone,** with runs from a real watch:
  - connect; the runs since the plan's first day appear, with the watch's km and heart rate;
  - refuse all access on a fresh install: the hint appears; allow it in Settings and sync: the runs come;
  - record or import a run, reopen the app: it is offered; confirm it; delete it in Health: it leaves PacePlan after the next sync;
  - a run that both the watch app and Strava wrote appears once;
  - airplane mode during a sync, then online: nothing is missing or doubled;
  - Sentry and PostHog show no km, time, heart rate or date.
- [ ] **Step 6:** In `docs/release.md`: the build needs the migration first; the App Store description and the TestFlight notes say that the app uses Apple Health (Apple requires it); the privacy label lists Fitness and Health; how to read "auto-match" of spec 12 from `run_logs` (share of answered runs with a `session_id`). Suggested commit: `test(mobile): E2E for run sync, and the release notes`.

---

**Not in this plan:**
- **Run evaluation and feasibility (Plan 5b):** on target / too fast / too slow, the 90% and 70% labels, heart-rate flags, feasibility warnings, VDOT suggestions from training, and the questions about feel and conditions. It also needs the Ch.9 detraining table checked or dropped.
- Background sync, notifications, km splits, routes, joining split runs, filling in a race result from the race-day run.
- Strava or Garmin APIs, manual entry, Android.
- Deleting single runs inside PacePlan: they are deleted in Apple Health, or with the account.
