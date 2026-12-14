# PacePlan Plan 2b: Data + Login Implementation Plan

**Status (2026-12-14):** Tasks 1–5 done (merged). Task 6 (Apple sign-in) waits for the Apple Developer account. A `profiles` table was approved on 2026-12-14; it lands with the rewritten Plan 3a, not here.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A runner can sign in with Google or Apple (no email login, owner 2026-12-12) when they tap "Tạo giáo án", and the database can hold their results, VDOT history, plan, sessions, run logs and disclaimer acceptance, readable only by them. Account deletion removes everything.

**Architecture:**
- **Database:** Supabase Postgres, defined by migrations in `supabase/migrations/`. RLS is on for every table, and every policy is `user_id = (select auth.uid())`. Every row cascades from `auth.users`.
- **Writes:** one RPC, `create_plan`, writes a plan and its sessions in one transaction. The other reads and writes (logs, VDOT updates) arrive in Plan 3 with the screens that need them.
- **App:** the code lives in `apps/mobile/src/auth/`: the client, the sign-in functions and a session provider.
- **Account deletion:** an Edge Function, `delete-account`.
- **Tests:** pgTAP, plus one integration test, against a local Supabase (`supabase start`), locally and on CI.

**Tech Stack:** Supabase CLI (local stack in Docker), Postgres + pgTAP, Deno Edge Function, `@supabase/supabase-js`, `expo-sqlite` (session storage via `expo-sqlite/localStorage/install`), `expo-web-browser` (already installed), `expo-apple-authentication` + `expo-crypto` (Task 6 only).

**Spec:** `docs/spec.md` 5 (M1 step 2), 6 (Profile: delete account), 7.5, 7.6, 7.10, 10. Roadmap: `docs/superpowers/plans/2026-12-11-pace-plan-roadmap-and-foundation.md`.

## Global Constraints

- No schema or RLS change without the user's approval. D3 below is the approval point. Any later change needs a new approval.
- No secrets in git:
  - The app reads `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from `apps/mobile/.env` (gitignored). `.env.example` is committed.
  - The service role key exists only inside the Edge Function runtime.
- Each user reads and writes only their own data (spec 10).
- Disclaimer acceptance is stored with its time every time a plan is created (spec 7.10).
- Account deletion is immediate and permanent and removes all data (spec 7.10). The confirm screen and the button belong to Plan 3 (Profile).
- Login is asked for only when the user taps "Tạo giáo án" (spec 5, step 2). The calculator keeps working without login.
- The database holds no training thresholds. Bounds such as the 1500 m minimum and the 7-day log window stay in `packages/core/src/rules.ts`. DB checks only reject impossible values (≤ 0, unknown enum text).
- `packages/core` still imports nothing from Supabase.
- UI rules: CLAUDE.md "UI code structure"; Vietnamese strings in `vi.ts`. The sign-in screen passes the `ui-ux-pro-max` pre-delivery checklist (spec 10).
- Before a task is done: `npm test`, `npm run typecheck`, `npm run lint` pass. From Task 1 on, `supabase test db` also passes. Never disable a test or lint rule.
- Do not commit without the user's review.

## Decision D3: schema and RLS (needs the user's approval before Task 1)

Owner 2026-12-12:
- plans plus a `planned_sessions` table;
- account deletion through an Edge Function with cascade;
- RLS tested with the local Supabase CLI and pgTAP, on CI too;
- Apple sign-in is the last task and waits for the Apple Developer account.

All tables live in `public`. Every table has `user_id uuid not null references auth.users on delete cascade`, an index on `user_id` and on every FK, RLS enabled, and 4 policies (select, insert, update, delete) `to authenticated` with `user_id = (select auth.uid())`. `anon` gets no grants. Ids are `bigint generated always as identity`. Times are `timestamptz`.

| # | Table | Columns (besides `id`, `user_id`, `created_at`) | Notes |
| --- | --- | --- | --- |
| a | `results` | `distance_m numeric not null > 0`, `duration_s integer not null > 0`, `result_date date not null`, `source text` in (`pace`, `test_log`), `bad_conditions boolean not null default false` | Every race result entered (spec 5 step 6). |
| b | `vdot_history` | `vdot numeric(4,1) not null > 0`, `result_id bigint null references results on delete set null`, `applied_at timestamptz not null default now()` | Only VDOTs the user confirmed (spec 7.5). The current VDOT is the latest `applied_at`. The "≥ 3 weeks since the last change" rule reads it. |
| c | `plans` | `input jsonb not null` (core `PlanInput`), `weeks jsonb not null` (each week without `sessions`), `peak_km numeric not null`, `max_long_run_km numeric not null`, `disclaimer_accepted_at timestamptz not null`, `status text not null default 'active'` in (`active`, `archived`) | Disclaimer acceptance is a column, not a table: a plan cannot exist without it. A unique partial index on `(user_id) where status = 'active'` allows one active plan. |
| d | `planned_sessions` | `plan_id bigint not null references plans on delete cascade`, `week_index integer not null`, `session_date date not null`, `kind text not null` in (`easy`, `long`, `quality`, `test`, `race`), `steps jsonb not null` | Unique `(plan_id, session_date)`: one session a day. Paces are not stored: steps are VDOT-independent (Plan 2a), so new paces only apply to sessions without a log. Insert and update also check that `plan_id` belongs to the user. |
| e | `run_logs` | `session_id bigint null references planned_sessions on delete set null`, `run_date date not null`, `distance_m numeric not null > 0`, `duration_s integer not null > 0`, `feel text not null` in (`easy`, `ok`, `hard`), `bad_conditions boolean not null default false`, `notes text`, `updated_at timestamptz not null default now()` | `session_id` null = free run (spec 7.6). Unique partial index on `(session_id) where session_id is not null`: one log per session. Insert and update check that `session_id`, when set, belongs to the user. |
| f | RPC `create_plan(p_input jsonb, p_weeks jsonb, p_sessions jsonb, p_peak_km numeric, p_max_long_run_km numeric, p_disclaimer_accepted boolean) returns bigint` | | `security invoker`, `set search_path = ''`. Refuses (22023) unless `p_disclaimer_accepted` is true and `p_sessions` is non-empty; the server stamps `disclaimer_accepted_at = now()` (final review A/B, owner OK 2026-12-13, migration `20261213063921`). In one transaction: archive the user's active plan, insert the plan, insert every session. Returns the new plan id. RLS still applies inside. |
| g | No `profiles` table in M1 | | The Profile screen reads goal and runs/week from the active plan. Age and HRmax arrive with the Plan 5 schema gate. |

**Login choices (owner 2026-12-12: Google and Apple only, no email login):**
- Google uses browser OAuth with PKCE (`signInWithOAuth`, then `expo-web-browser` `openAuthSessionAsync`) and redirects to `paceplan://auth/callback`. This adds no native Google SDK.
- Apple uses native `expo-apple-authentication` and `signInWithIdToken` with a nonce.
- Until Task 6 lands, Google is the only way in. App Store review needs both (Guideline 4.8), so Apple must land before TestFlight (Plan 4).

## Review Focus

1. **User A touches user B's data.** A sees no row of B's. A cannot insert a session into B's plan or a log against B's session, and cannot move B's row to A. → Task 1 pgTAP `rls_isolation.test.sql`.
2. **A table added later without RLS.** Every `public` table must have RLS enabled and a `user_id` that cascades from `auth.users`. → Task 1 pgTAP `rls_coverage.test.sql`, which reads the catalog, not a fixed list.
3. **Creating a second plan, or a failed create.** The old plan is archived and only one stays active. A session list with two sessions on one date fails, and no half plan stays. → Task 2 pgTAP `create_plan.test.sql`.
4. **The Google redirect comes back with an error or without a code** (consent denied, provider misconfigured). The screen shows an error and the user can try again; no crash, no half session. → Task 4 test `auth.test.ts` (`failed`).
5. **The user cancels Google or Apple sign-in.** They stay on the sign-in screen with no error message. → Task 4 and Task 6 tests.

## File structure

```
supabase/
  config.toml                         # supabase init; auth redirect URLs, providers
  migrations/<ts>_init.sql            # D3 a–e: tables, indexes, RLS, grants
  migrations/<ts>_create_plan.sql     # D3 f
  tests/rls_isolation.test.sql        # pgTAP
  tests/rls_coverage.test.sql
  tests/create_plan.test.sql
  functions/delete-account/index.ts   # Deno
  functions/tests/delete-account.test.ts  # integration (vitest, local stack)
apps/mobile/
  .env.example
  src/auth/supabase.ts                # createClient; session in expo-sqlite localStorage
  src/auth/database.types.ts          # generated: supabase gen types --local
  src/auth/auth.ts                    # signInWithGoogle, signOut, deleteAccount (+ signInWithApple in Task 6)
  src/auth/SessionProvider.tsx        # context + useSession()
  src/screens/sign-in/                # SignInScreen, useSignInScreen, styles
  src/app/sign-in.tsx                 # re-exports the screen
.github/workflows/ci.yml              # + job `db`
```

---

### Task 1: Local Supabase, schema and RLS (needs D3 approved)

**Files:** Create `supabase/config.toml`, `supabase/migrations/<ts>_init.sql`, `supabase/tests/rls_isolation.test.sql`, `supabase/tests/rls_coverage.test.sql`. Modify `.github/workflows/ci.yml` and the root `package.json` (script `test:db`: `supabase test db`). Modify the roadmap row 2b: the Apple account gates only Task 6.

**Interfaces:** Produces tables D3 a–e, exactly as named there.

- [ ] **Step 1:** `npx supabase init` at the repo root, then `npx supabase start`. Expected: the local API URL and keys are printed. Add `supabase` to the root devDependencies so CI and teammates use one version.
- [ ] **Step 2: Write the failing tests.**
  - `rls_isolation.test.sql`: create users A and B in `auth.users`. As B, insert one row in every table. Then, with `set local role authenticated` and `request.jwt.claims` set to A, assert:
    - `results_eq('select count(*) from <table>', array[0::bigint])` for each table;
    - `throws_ok` on inserting a `planned_sessions` row with B's `plan_id`;
    - `throws_ok` on inserting a `run_logs` row with B's `session_id`;
    - `is_empty` on `update results set user_id = A where user_id = B returning id`;
    - `throws_ok` on any insert as `anon`.
  - `rls_coverage.test.sql`: for every table in `pg_tables where schemaname = 'public'`, `relrowsecurity` is true, and a `user_id` FK exists to `auth.users` with `confdeltype = 'c'`. A further check: deleting user B from `auth.users` leaves 0 rows of B's in every table.
- [ ] **Step 3:** `npx supabase test db`. Expected: FAIL (tables missing).
- [ ] **Step 4:** Write `<ts>_init.sql` per D3 a–e. Write the policies with `(select auth.uid())`. Ownership checks for `plan_id`/`session_id` go in `with check (exists (...))` on insert and update.
- [ ] **Step 5:** `npx supabase db reset && npx supabase test db`. Expected: PASS.
- [ ] **Step 6:** Add CI job `db`: `supabase/setup-cli@v1` (same version as devDependencies), `supabase start`, `supabase test db`. Push a branch; expected: the `db` job is green.
- [ ] **Step 7:** The user reviews and commits: `feat(db): schema and RLS for results, VDOT, plans, sessions and logs`.

### Task 2: `create_plan` RPC

**Files:** Create `supabase/migrations/<ts>_create_plan.sql` and `supabase/tests/create_plan.test.sql`.

**Interfaces:** Produces `create_plan(...) returns bigint` (D3 f). Plan 3 calls it via `supabase.rpc('create_plan', {...})`.

- [ ] **Step 1: Write the failing test** (as user A):
  - the first call returns an id; that plan is active and has as many sessions as `p_sessions`;
  - a second call archives the first plan; `select count(*) from plans where status = 'active'` = 1;
  - a call with two sessions on one date throws, and plan and session counts are unchanged;
  - `p_disclaimer_accepted_at` null throws;
  - as user B, A's plans stay invisible.
- [ ] **Step 2:** `npx supabase test db`. Expected: FAIL.
- [ ] **Step 3:** Write the function (plpgsql, `security invoker`, `set search_path = ''`, fully qualified names). `p_sessions` is a JSON array of `{ week_index, session_date, kind, steps }`; insert them with `jsonb_to_recordset`. `grant execute ... to authenticated`; revoke from `anon` and `public`.
- [ ] **Step 4:** `npx supabase test db`. Expected: PASS.
- [ ] **Step 5:** The user reviews and commits: `feat(db): create_plan writes a plan and its sessions atomically`.

### Task 3: Supabase client, types and session provider

**Files:**
- Create `apps/mobile/.env.example`, `src/auth/supabase.ts`, `src/auth/database.types.ts`, `src/auth/SessionProvider.tsx` and `src/auth/__tests__/SessionProvider.test.tsx`.
- Modify `src/app/_layout.tsx` (wrap with `SessionProvider`), `package.json` (deps, plus the root script `gen:types`) and `ci.yml` (the `db` job checks that the generated types are up to date with `git diff --exit-code`).

**Interfaces:**
- Produces `supabase` (typed `SupabaseClient<Database>`, `flowType: 'pkce'`, `autoRefreshToken`, `persistSession`, `detectSessionInUrl: false`).
- Produces `useSession(): { session: Session | null; loading: boolean }`.

- [ ] **Step 1:** `npx expo install @supabase/supabase-js expo-sqlite`. Import `expo-sqlite/localStorage/install` in `supabase.ts` and pass `storage: localStorage`. Start and stop auto-refresh on `AppState` changes. Throw at startup if either env var is missing: a missing key is a setup bug.
- [ ] **Step 2: Write the failing test** with `@supabase/supabase-js` mocked:
  - `useSession()` is `loading: true` until `getSession` resolves, then returns its session;
  - an `onAuthStateChange` `SIGNED_OUT` event sets `session` to null;
  - unmount unsubscribes.
- [ ] **Step 3:** Run `npx jest src/auth`. Expected: FAIL. Implement the provider, then run again. Expected: PASS.
- [ ] **Step 4:** `npm run gen:types` (`supabase gen types typescript --local > apps/mobile/src/auth/database.types.ts`); typecheck passes.
- [ ] **Step 5:** The user reviews and commits: `feat(mobile): Supabase client and session provider`.

### Task 4: Sign-in screen with Google, "Tạo giáo án" entry (gate for the manual check: Google Cloud OAuth client created by the user; free)

**Files:**
- Create `src/auth/auth.ts` and `src/auth/__tests__/auth.test.ts`.
- Create `src/screens/sign-in/{SignInScreen.tsx,useSignInScreen.ts,SignInScreen.styles.ts,__tests__/}` and the route `src/app/sign-in.tsx`.
- Modify the Pace screen (add a pinned secondary action "Tạo giáo án") and `src/i18n/vi.ts`.
- Modify `supabase/config.toml`:
  - `site_url = "paceplan://"`, `additional_redirect_urls = ["paceplan://auth/callback"]`;
  - `[auth.external.google] enabled = true`, `client_id = "env(SUPABASE_AUTH_GOOGLE_CLIENT_ID)"`, `secret = "env(SUPABASE_AUTH_GOOGLE_SECRET)"`.
- Add both names to `supabase/.env.example`.

**Interfaces:**
- Produces `signInWithGoogle(): Promise<{ ok: true } | { ok: false; error: 'cancelled' | 'failed' | 'network' }>`.
- Produces `signOut(): Promise<void>`.
- "Tạo giáo án" goes to `/sign-in` when signed out. When signed in it stays a no-op stub until Plan 3 replaces the target. Plan 3 also carries the entered result over (spec 5 step 2). After sign-in the screen goes back.
- `paceplan://auth/callback` is only the OAuth redirect target that `openAuthSessionAsync` waits for. No route file is needed for it.

- [ ] **Step 1: Write the failing tests.**
  - `auth.test.ts`:
    - `signInWithGoogle` calls `signInWithOAuth({ provider: 'google', options: { redirectTo: 'paceplan://auth/callback', skipBrowserRedirect: true } })`;
    - it opens `WebBrowser.openAuthSessionAsync(url, 'paceplan://auth/callback')` and, on `success`, calls `exchangeCodeForSession` with the `code` from the returned URL;
    - it returns `cancelled` on `cancel`/`dismiss`;
    - it returns `failed` for a returned URL with `error=` or without `code`, or when the exchange fails.
  - Sign-in screen test, rendered with its real hook:
    - the screen shows the Google button and the line "Dựa trên phương pháp Jack Daniels";
    - on `cancelled`, no error is shown (Review Focus 5);
    - on `failed` or `network`, an inline error shows and is announced;
    - on success it goes back.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement `auth.ts`, the screen and the route.
- [ ] **Step 4:** `npm test`. Expected: PASS. Run the `ui-ux-pro-max` pre-delivery checklist on the sign-in screen and fix what it finds.
- [ ] **Step 5: Manual check on the simulator** against the local stack, with the user's Google client: tap "Tạo giáo án", sign in with Google and land back on Pace.
- [ ] **Step 6:** The user reviews and commits: `feat(mobile): sign in with Google`.

### Task 5: Delete account (Edge Function)

**Files:** Create `supabase/functions/delete-account/index.ts` and `supabase/functions/tests/delete-account.test.ts`. Modify `src/auth/auth.ts` and the root `package.json` (script `test:functions`, run by CI job `db` after `supabase start`).

**Interfaces:**
- Produces Edge Function `POST /functions/v1/delete-account`: 204 on success; 401 without a valid user JWT.
- Produces `deleteAccount(): Promise<{ ok: true } | { ok: false; error: 'network' }>`. It invokes the function, then calls `signOut()`.

- [ ] **Step 1: Write the failing integration test** (vitest; URL and keys read from `supabase status -o env`):
  - create a user with the admin API, sign in, and insert one row in `results` and one plan through `create_plan`;
  - call the function with the user's token: 204, `auth.admin.getUserById` finds nothing, and the service role sees 0 rows for that `user_id` in every table;
  - a call with no token or the anon key returns 401.
- [ ] **Step 2:** `npx supabase functions serve` + `npm run test:functions`. Expected: FAIL.
- [ ] **Step 3:** Implement the function:
  - read the caller with `createClient(url, anonKey, { global: { headers: { Authorization } } }).auth.getUser()`;
  - delete them with a service-role client: `auth.admin.deleteUser(user.id)`;
  - the cascade removes the data.
- [ ] **Step 4:** PASS. Add a jest test for `deleteAccount` (mocked `functions.invoke`): on success it signs out.
- [ ] **Step 5:** The user reviews and commits: `feat: delete account through an Edge Function`.

### Task 6: Apple sign-in (gate: Apple Developer account; bundle id set in `app.json`)

**Files:** Modify `src/auth/auth.ts`, the sign-in screen, `vi.ts`, `app.json` (`ios.usesAppleSignIn: true`, the real `bundleIdentifier`, plugin `expo-apple-authentication`) and `supabase/config.toml` (`[auth.external.apple] enabled = true`, `client_id` = the bundle id).

**Interfaces:** Produces `signInWithApple(): Promise<{ ok: true } | { ok: false; error: 'cancelled' | 'unavailable' | 'network' }>`.

- [ ] **Step 1:** `npx expo install expo-apple-authentication expo-crypto`.
- [ ] **Step 2: Write the failing tests:**
  - a raw nonce is generated, and its SHA-256 goes to `AppleAuthentication.signInAsync({ requestedScopes: [FULL_NAME, EMAIL], nonce })`;
  - `signInWithIdToken({ provider: 'apple', token: identityToken, nonce: raw })` is then called with the raw nonce;
  - `ERR_REQUEST_CANCELED` returns `cancelled` with no error shown;
  - `isAvailableAsync() === false` hides the button.
- [ ] **Step 3:** FAIL → implement → PASS. Use the native Apple button (`AppleAuthenticationButton`, black style), as Apple's guidelines require.
- [ ] **Step 4: Manual check on a device** (dev build signed with the account): sign in and land on Pace.
- [ ] **Step 5:** The user reviews and commits: `feat(mobile): sign in with Apple`.

## After Plan 2b

- Plan 3 builds the create-plan flow on `create_plan`, plus Today, Plan, Profile (sign out; delete account with a confirm screen), Pace history and logging, reading and writing the D3 tables.
- Deploying to the cloud project (`supabase link`, `db push`, `functions deploy`, provider secrets) happens with Plan 4's release, with the user.
