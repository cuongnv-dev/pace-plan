# PacePlan Plan 4: M1 Release Implementation Plan

**Status (2026-12-19):** Approved by the owner, in progress (subagent-driven). D1–D8 as proposed; D2: icon A, five pace bars. The Apple Developer account is ready.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 5–10 beta runners install PacePlan from TestFlight, and we see its errors, its three usage events, and can fix it over the air.

**Architecture:**
- **E2E:** Maestro drives a Release simulator build. Google cannot be automated, so an E2E build signs in with an access token passed as a launch argument. The server still checks that token, so it opens nothing.
- **Monitoring:** one folder, `src/monitoring/`, is the only place that imports Sentry and PostHog. Both are off without their key and in development.
- **Release:** one EAS workflow, started by hand. It runs the smoke flow, then builds for TestFlight when native code changed, or publishes an update when only JavaScript changed.

**Tech Stack:** Expo SDK 58, EAS Build/Submit/Update/Workflows, Maestro CLI, `@sentry/react-native` (~8.28, the SDK 58 version), `posthog-react-native` 5, `expo-updates`, `expo-apple-authentication`, Supabase CLI 3.6, GitHub Pages.

**Spec:** `docs/spec.md` sections 5 (step 2), 7.10, 10 (Tests, Release, Monitoring), 11, 12. Roadmap row 4 in `2026-12-11-pace-plan-roadmap-and-foundation.md`. Apple sign-in was Plan 2b Task 6; Task 6 here replaces it.

## Found while planning

- The cloud Supabase project exists in Sydney but is **empty**: no migration, no function. Nothing has ever run outside the local stack.
- The app icon and splash are still **Expo's defaults**, and the bundle id is `com.anonymous.pace-plan`. The bundle id can never change after the first upload.
- `saveVdot` looks a result up by its values, so **distance, time and date are in the request URL**. Sentry records request URLs by default, in JavaScript and in the native SDK. Both must be closed.
- A server error (not a network one) is turned into "Thử lại nhé" and lost. Sentry would never see it without an explicit report.
- `eas-cli` on this Mac is 0.59.0 (current: 28.5.0) and not logged in. Maestro is not installed.

## Decisions for the owner

| | Question | Proposal |
| --- | --- | --- |
| D1 | Bundle id, permanent | `com.cuongnv.paceplan` |
| D2 | App icon and splash | I draw 2–3 options in lime on black from the design tokens; you pick one |
| D3 | Where E2E runs | The signed-in main flow runs on your Mac against local Supabase, one command before each release. The signed-out smoke flow runs on EAS as a gate in the release workflow. EAS Macs cannot reach the local database; a second cloud project only for tests is the alternative. **Changed 2026-12-19 (owner):** Maestro jobs on EAS need a paid plan, so both flows run only on the Mac, before each release |
| D4 | EAS plan | Free: 15 iOS builds and 60 workflow minutes a month. A release uses 1–2 builds, so start it by hand, not on every push |
| D5 | Usage statistics | Anonymous: a random id per install, never linked to the account, no event properties. This is enough for spec 12 (activation, days opened). No opt-out switch; the legal reader is asked whether one is needed |
| D6 | Region of Sentry and PostHog | EU for both; it cannot be changed after the project is created |
| D7 | Supabase plan in the beta | Free. Known limits: paused after 1 week without activity, no backups. Move to a paid plan before a public launch |
| D8 | New dependencies | `@sentry/react-native`, `posthog-react-native`, `expo-updates`, `expo-apple-authentication`. Not added: session replay, tracing, feature flags |

## Owner steps (gates)

Tasks 1–4 can be built and tested before any of these exist. Accounts, payments, passwords and keys are always entered by the owner, never by the agent.

| Gate | Needed by |
| --- | --- |
| D1 and D2 answered | Task 1 |
| Sentry project (EU, React Native) and PostHog project (EU); in both, IP storage turned off in the project settings | Task 7 (real keys) |
| GitHub Pages: Settings → Pages → Source "GitHub Actions" | Task 4, last step |
| Terms and privacy read by someone who knows Vietnamese data law: data in Sydney, statistics in the EU, consent for anonymous statistics | Inviting testers, Task 8 |
| Paid Apple Developer account | Task 6 device check, Task 7 |
| Expo account, `eas login` | Task 7 |

## Global Constraints

- iPhone only, dark only, UI in Vietnamese. Short strings live in `apps/mobile/src/i18n/vi.ts`, page texts in `apps/mobile/src/content/pages.ts`.
- No secret in git; the repo is public. `EXPO_PUBLIC_*` values are public by design; `SENTRY_AUTH_TOKEN` and every key file are not.
- Sentry and PostHog never receive race results, VDOT, goal, personal data, email, name or user id (spec 7.10, 10).
- PostHog events in M1, exactly: `app_opened`, `plan_created`, `vdot_updated` (spec 12).
- No schema or RLS change. Task 5 applies the existing migrations unchanged.
- Read the SDK 58 docs before touching an Expo or EAS API (`apps/mobile/AGENTS.md`). Never edit `ios/`; configure through `app.json`.
- After adding a dependency run `npm run licenses --workspace apps/mobile`, or the licenses test fails.
- **All checks** = `npm test`, `npm run typecheck`, `npm run lint`. Never disable a test or lint rule.
- Implementers do not commit. The controller commits on this branch after a task passes review (owner, 2026-12-19, for this plan only), with the suggested message and no co-author trailer. No push without the owner's yes.
- Every step on a cloud service (database push, config push, build, submit, update, invite) waits for the owner's yes for that step.
- Branch `feat/plan-4-m1-release` from `develop` (PR #33 is merged). Paths are under `apps/mobile/` unless they start with `.github/`, `docs/` or `supabase/`.

## Review Focus

1. **The app crashes right after a runner saves a 5K of 20:00.** The report holds no distance, time, date or weight, in its URLs, messages or native breadcrumbs. → Task 2.
2. **The database refuses a write.** The runner sees today's message, and Sentry gets one report with a status and a code. No network is not reported. → Task 2.
3. **A save fails and the runner taps again.** One `plan_created` or `vdot_updated`, sent only after the save worked. → Task 3.
4. **The runner opens Control Center or the Google sheet and comes back.** That is not a new `app_opened`; coming back from the background is. → Task 3.
5. **A JavaScript update needs native code that an older build lacks.** The older build never receives it. → Task 7 (`fingerprint` runtime version), checked in Task 8.

---

## File structure

```
.github/workflows/pages.yml          # builds and deploys the public legal pages
docs/release.md                      # how to release, roll back, and the beta checklist
apps/mobile/
  app.json                           # id, icon, encryption, privacy manifest, plugins, updates
  eas.json                           # profiles e2e and production
  .eas/workflows/release.yml
  .maestro/{smoke,main}.yml
  scripts/e2e.mjs                    # test user + token, runs the flows, removes the user
  scripts/site.mjs                   # pages.ts -> static HTML
  src/auth/e2eToken.ts               # the launch argument, E2E builds only
  src/monitoring/{start,errors,analytics}.ts
  src/screens/sign-in/components/AppleButton.tsx
```

Suggested PRs: Task 1; Tasks 2–3; Task 4; Task 5 (docs only); Task 6; Tasks 7–8.

---

### Task 1: App identity and the E2E main flow

**Files:**
- Create: `src/auth/e2eToken.ts`, `src/auth/__tests__/e2eToken.test.ts`, `scripts/e2e.mjs`, `.maestro/smoke.yml`, `.maestro/main.yml`, the icon and splash files picked in D2
- Modify: `app.json`, `src/auth/auth.ts`, `src/auth/__mocks__/supabase.ts` (add `setSession`), `package.json` (script `e2e`)
- Test: `src/auth/__tests__/auth.test.ts`

**Interfaces:**
- Produces: `e2eToken(): string | null`. It returns null unless `process.env.EXPO_PUBLIC_E2E === '1'`, else the launch argument `e2eToken`, read with `Settings.get` from `react-native` (iOS puts launch arguments in UserDefaults).
- Produces: `npm run e2e --workspace apps/mobile`.

- [ ] **Step 1:** In `app.json` set `ios.bundleIdentifier` (D1), the icon and splash (D2), and `ios.config.usesNonExemptEncryption: false`. Replace the art inside `assets/expo.icon` as well: iOS uses that file, not `icon.png`.
- [ ] **Step 2: Write the failing tests** in `auth.test.ts`, with `../e2eToken` mocked:

```ts
it('an E2E build signs in with the token from the launch argument, without a browser', async () => {
  jest.mocked(e2eToken).mockReturnValue('jwt');
  auth.setSession.mockResolvedValue({ data: {}, error: null } as never);
  await expect(signInWithGoogle()).resolves.toEqual({ ok: true });
  expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'jwt', refresh_token: 'e2e' });
  expect(browser).not.toHaveBeenCalled();
});
```

  And in a new `e2eToken.test.ts`: with `EXPO_PUBLIC_E2E` unset, `e2eToken()` is null even when `Settings.get` returns a value.
- [ ] **Step 3:** Run `npx jest src/auth` in `apps/mobile`. Expected: FAIL. Implement: the first line of `googleFlow` uses the token when there is one. Run again. Expected: PASS.
- [ ] **Step 4:** Write `.maestro/smoke.yml`. `appId` is the D1 id; start with `launchApp` and `clearState: true`.
  - Tap `5K`, type `2000` into "Thời gian", tap "Tính".
  - Assert the label `VDOT ước tính: 49,8` and the T pace `4:16/km`.
  - Open "Giới thiệu", then "Chính sách quyền riêng tư"; assert its title; "Đóng" back to the calculator.
- [ ] **Step 5:** Write `.maestro/main.yml`. It launches with `arguments: { e2eToken: ${E2E_TOKEN} }` and the same 5K result, then:
  - "Tạo giáo án" → "Tiếp tục với Google" → goal HM, default race date, goal time `14500` → "Tiếp tục".
  - 40 km a week, longest run 15 km, 4 runs, consistent "Từ 6 tuần" → "Tiếp tục". HM has no plan choice, and generating takes about 5 seconds: wait for "Xem lại giáo án".
  - "Lưu giáo án" is disabled until the disclaimer is ticked. Save, then assert the "Hôm nay" title.
  - Tab "Giáo án": assert "Half marathon". Tab "Pace": assert `49,8`.
  - "Sửa" → `2100` → "Tính" → "Lưu sửa đổi" → assert `47,0`.
  - Stop the app and start it again with the same token: the plan is still there, without signing in.
  - Tab "Hồ sơ" → "Xóa tài khoản" → "Xóa vĩnh viễn" → assert the calculator.
- [ ] **Step 6:** Write `scripts/e2e.mjs`. It takes keys from `npx supabase status -o env` and stops unless `API_URL` is `127.0.0.1` or `localhost`.
  - Create a user with the admin API and sign a 1-day HS256 token, as `supabase/functions/tests/delete-account.test.ts` does. (Checked 2026-12-19: `setSession` accepts it on the local stack, and refuses a wrong signature.)
  - Build and install with `npx expo run:ios --configuration Release`, with `EXPO_PUBLIC_E2E=1`, the local URL and key, and `SENTRY_DISABLE_AUTO_UPLOAD=true` in the environment. `--no-build` skips this and reuses the installed app.
  - Run `maestro test -e E2E_TOKEN=… .maestro`. Exit with Maestro's code.
  - In `finally`, delete the user if the flow did not.
- [ ] **Step 7:** The owner installs Maestro with the commands in its docs (Homebrew tap, Java 17 is present). Run `npm run e2e --workspace apps/mobile`. Expected: both flows pass, and no `e2e-…` user is left in local Auth. If Maestro does not support iOS 27 yet, use an iOS 26 simulator and write that in `docs/release.md`.
- [ ] **Step 8:** All checks. Suggested commit: `feat(mobile): app identity and Maestro flows for the main path`.

### Task 2: Error reporting with Sentry

**Files:**
- Create: `src/monitoring/errors.ts`, `src/monitoring/start.ts`, `src/monitoring/__tests__/errors.test.ts`
- Modify: `index.ts`, `metro.config.js`, `app.json` (plugin `@sentry/react-native/expo`, no org or project: they come from `SENTRY_ORG` and `SENTRY_PROJECT`), `src/data/failure.ts`, `src/auth/auth.ts`, `.env.example`, `src/content/licenses.json`

**Interfaces:**
- Produces: `initErrorReporting(): void`. `src/monitoring/start.ts` calls it, and `index.ts` imports that file first. A call written in `index.ts` itself would run after all imports, so an error while the app loads would be lost.
- Produces: `reportFailure(area: 'data' | 'auth' | 'delete-account', f: { status?: number; code?: string }): void`.
- Produces: `scrubEvent(event)` and `scrubBreadcrumb(crumb)`, pure, used as `beforeSend` and `beforeBreadcrumb`.
- Changes: `failure(res: { status: number; error?: { code?: string } | null })`; its callers stay as they are.

- [ ] **Step 1:** `npx expo install @sentry/react-native`, then `npm run licenses`.
- [ ] **Step 2: Write the failing tests** (Review Focus 1 and 2):

```ts
const url = 'https://x.supabase.co/rest/v1/results?distance_m=eq.5000&duration_s=eq.1200&result_date=eq.2026-12-19';

it('keeps no query string in a breadcrumb', () => {
  const crumb = scrubBreadcrumb({ category: 'fetch', data: { url, method: 'GET', status_code: 500 } });
  expect(crumb?.data).toEqual({ url: 'https://x.supabase.co/rest/v1/results', method: 'GET', status_code: 500 });
});
it('drops console breadcrumbs', () => expect(scrubBreadcrumb({ category: 'console', message: 'weight 65' })).toBeNull());
it('cleans an event: user, request query and breadcrumbs added by the native SDK', () => {
  const event = scrubEvent({ user: { id: 'u1' }, request: { url }, breadcrumbs: [{ data: { url, 'http.query': 'duration_s=eq.1200' } }] });
  expect(JSON.stringify(event)).not.toMatch(/1200|u1/);
});
it('reports status and code only', () => {
  reportFailure('data', { status: 409, code: '23505' });
  expect(Sentry.captureMessage).toHaveBeenCalledWith('data failed: 409 23505', 'error');
});
```

  In `planApi.test.ts`: a write refused with status 400 and code `23514` calls `reportFailure` once, without the message or details of the database error, which can hold the row. Status 0 does not call it. In `auth.test.ts`: `failed` reports; `network` and `cancelled` do not.
- [ ] **Step 3:** Run `npx jest src/monitoring src/data src/auth`. Expected: FAIL. Implement. `Sentry.init` options, exactly:

| Option | Value |
| --- | --- |
| `dsn` | `process.env.EXPO_PUBLIC_SENTRY_DSN` |
| `enabled` | a DSN is set and not `__DEV__` |
| `sendDefaultPii` | `false` |
| `enableNetworkBreadcrumbs` | `false`: the native SDK would record full URLs, and `beforeSend` never sees a native crash |
| `beforeSend`, `beforeBreadcrumb` | the two scrub functions |

  No tracing, replay, logs or feedback. Do not use `Sentry.wrap`: it records what the runner touches.
- [ ] **Step 4:** `metro.config.js`: `withUnistylesConfig(getSentryExpoConfig(__dirname))`.
- [ ] **Step 5:** Run the tests again. Expected: PASS. Run `npm run e2e`. Expected: PASS, which proves that the Release build still starts with the new Metro config.
- [ ] **Step 6:** All checks. Suggested commit: `feat(mobile): report errors to Sentry without runners' data`.

### Task 3: Usage events with PostHog

**Files:**
- Create: `src/monitoring/analytics.ts`, `src/monitoring/__tests__/analytics.test.ts`
- Modify: `src/monitoring/start.ts` (calls `startAnalytics()`), `src/screens/plan-review/usePlanReviewScreen.ts`, `src/screens/new-result/useNewResultScreen.ts`, `src/auth/auth.ts`, `.env.example`, `src/content/licenses.json`
- Test: also `PlanReviewScreen.test.tsx`, `NewResultScreen.test.tsx`, `auth.test.ts`

**Interfaces:**
- Produces: `startAnalytics(): void`, `track(event: 'app_opened' | 'plan_created' | 'vdot_updated'): void`, `forgetInstall(): void`.
- `track` takes no properties, so no caller can send personal data.

- [ ] **Step 1:** `npx expo install posthog-react-native`, then `npm run licenses`.
- [ ] **Step 2: Write the failing tests** (Review Focus 3 and 4):
  - `startAnalytics()` sends `app_opened` once. `AppState` `active → inactive → active` sends nothing more. `active → inactive → background → inactive → active` sends one more.
  - Without `EXPO_PUBLIC_POSTHOG_KEY`, no client is created and `track` does nothing.
  - Plan review: a refused save sends nothing; the retry that works sends `plan_created` once.
  - New result: "Cập nhật VDOT" sends `vdot_updated` once. A correction, a removal and "Giữ VDOT cũ" send nothing: the event counts new results.
  - `deleteAccount()` calls `forgetInstall()` on success only.
- [ ] **Step 3:** Run these test files. Expected: FAIL. Implement. `plan_created` goes right after the `!saved.ok` check in `onCreate`, before the reload, which can fail on its own. `vdot_updated` goes in the hook, not in `saveVdot`: saving a plan calls that too. Client options, exactly: `host: 'https://eu.i.posthog.com'`, `customStorage: localStorage` (from `expo-sqlite/localStorage/install`, so no new storage package), `personProfiles: 'never'`, `disableGeoip: true`, `captureAppLifecycleEvents: false`, `preloadFeatureFlags: false`, `disableRemoteFeatureFlags: true`, `disableSurveys: true`, `enableSessionReplay: false`, `disabled: __DEV__`. Never call `identify`. `forgetInstall` calls `reset()`. No `PostHogProvider`: it would capture screens by itself.
- [ ] **Step 4:** Run again. Expected: PASS. All checks. Suggested commit: `feat(mobile): count app opens, saved plans and VDOT updates anonymously`.

### Task 4: Privacy text, privacy manifest and the public pages

**Files:**
- Create: `scripts/site.mjs`, `.github/workflows/pages.yml`
- Modify: `src/content/pages.ts`, `app.json` (`ios.privacyManifests`), `package.json` (script `site`), `PageScreen.test.tsx`

**Interfaces:**
- Produces: `npm run site --workspace apps/mobile -- <outDir>`, which writes `index.html` (app name, contact email, two links), `privacy/index.html` and `terms/index.html`.
- Produces: the URLs used in App Store Connect: `https://cuongnv-dev.github.io/pace-plan/privacy/` and `…/terms/`.

- [ ] **Step 1: Write the failing tests** in `PageScreen.test.tsx`: the privacy page names Google, Apple, Sentry and PostHog, and "Liên minh châu Âu".
- [ ] **Step 2:** Change the privacy page: `updated` to the day of the change (the existing date test follows it), the start of "Dữ liệu chúng tôi lưu", and one new section after "Khi chưa đăng nhập". Copy, for the owner to approve with this plan:

> **Dữ liệu chúng tôi lưu** (replaces the first clause): Email từ tài khoản Google hoặc Apple bạn dùng để đăng nhập; với Google, cả tên và ảnh đại diện. Với Apple, bạn có thể ẩn email thật.
>
> **Báo lỗi và thống kê:** Khi ứng dụng gặp lỗi, Sentry nhận báo cáo gồm loại máy, phiên bản iOS và vị trí lỗi trong ứng dụng. PostHog đếm số lần mở ứng dụng, lưu giáo án và cập nhật VDOT, kèm loại máy và một mã ngẫu nhiên của lần cài đặt. Hai dịch vụ này không nhận tên, email, kết quả chạy, VDOT hay thông tin cá nhân của bạn. Dữ liệu này được lưu tại Liên minh châu Âu. Bản cập nhật của ứng dụng được tải từ Expo.

- [ ] **Step 3:** `ios.privacyManifests.NSPrivacyCollectedDataTypes`, none used for tracking:

| Type | Linked to the user | Purpose |
| --- | --- | --- |
| EmailAddress, Name, UserID, Fitness (results), Health (weight, height), OtherDataTypes (birth year, sex) | yes | AppFunctionality |
| CrashData, OtherDiagnosticData | no | AppFunctionality |
| ProductInteraction | no | Analytics |

  Run `npx expo prebuild -p ios` and read `ios/PacePlan/PrivacyInfo.xcprivacy`: the types are there, and the three API reasons Expo already writes are still there.
- [ ] **Step 4:** `scripts/site.mjs`: read `pages.ts` with the installed `typescript` (`ts.transpileModule` to CommonJS, then evaluate with a small `require` for `./contact` and `./licenses.json`; checked 2026-12-19). The text stays in one place. Escape HTML; `lang="vi"`, a viewport tag, readable without JavaScript. The script ends with its own check: it throws when an output lacks a section heading of its page or contains `[chưa điền]`.
- [ ] **Step 5:** `pages.yml`: on a push to `develop` that touches `apps/mobile/src/content/**` or the script, and by hand. `npm ci`, `npm run site`, then GitHub's official Pages actions with `pages: write` and `id-token: write` on the deploy job only.
- [ ] **Step 6:** All checks. Suggested commit: `feat: privacy text for error reports and statistics, with public legal pages`. After the merge and the Pages gate, open both URLs on a phone.

### Task 5: The cloud database

**Files:** Create `docs/release.md` (section "Cloud Supabase"). No code change.

Each command runs only after the owner's yes; the owner runs `supabase login`. The `db` and `migration` commands use the **local** database unless they get `--remote`.

- [ ] **Step 1:** `npm run test:db` and `npm run test:functions` on the local stack. Expected: all pass.
- [ ] **Step 2:** `npx supabase link` to the `pace-plan` project, then `npx supabase db push --remote --dry-run`. Expected: exactly the 5 files in `supabase/migrations`. Show the list, then run it without `--dry-run`.
- [ ] **Step 3:** `npx supabase functions deploy delete-account`.
- [ ] **Step 4:** Auth: in Google Cloud the owner adds `https://<project ref>.supabase.co/auth/v1/callback` to the OAuth client, and publishes the consent screen (in "Testing" only listed accounts can sign in). Then read `npx supabase config diff`, and run `npx supabase config push`. Accept only the auth changes (`site_url`, redirect URL, Google on, email off); stop on anything else.
- [ ] **Step 5:** Verify the cloud: `npx supabase migration list --remote` shows the 5 migrations on both sides, `npx supabase db diff --remote` is empty, and `npx supabase db advisors --remote --type security` reports no table without RLS.
- [ ] **Step 6:** Run the app on the simulator with the cloud URL and publishable key in `.env.local`. The owner signs in with Google, creates a plan, and deletes the account. Expected: no row and no user is left. Remove `.env.local` afterwards.
- [ ] **Step 7:** Write what was done in `docs/release.md`, without the project's keys. Suggested commit: `docs: how the cloud database is set up`.

### Task 6: Sign in with Apple (gate: Apple Developer account for the device check)

**Files:**
- Create: `src/screens/sign-in/components/AppleButton.tsx`
- Modify: `src/auth/auth.ts`, `useSignInScreen.ts`, `SignInScreen.tsx`, `app.json` (`ios.usesAppleSignIn: true`, plugin `expo-apple-authentication`), `supabase/config.jsonc` (`apple.enabled: true`, `client_id` = the bundle id, no secret: the native flow needs none), `src/content/licenses.json`
- Test: `auth.test.ts`, `SignInScreen.test.tsx`

**Interfaces:**
- Produces: `signInWithApple(): Promise<SignInResult>`, the same result type as Google.
- Produces: `appleSignInAvailable(): Promise<boolean>`.

- [ ] **Step 1:** `npx expo install expo-apple-authentication`, then `npm run licenses`.
- [ ] **Step 2: Write the failing tests:**
  - `signInAsync` gets `requestedScopes: [EMAIL]` and the SHA-256 (hex) of a random nonce; `signInWithIdToken({ provider: 'apple', token, nonce })` gets the raw nonce. Only the email is requested: nothing in the app uses the name.
  - An error with code `ERR_REQUEST_CANCELED` gives `cancelled`, and the screen shows no error.
  - No `identityToken` gives `failed`; a lost connection gives `network`.
  - Not available: no Apple button, and Google still works.
  - After Apple, a pending result opens create-plan on top of Today, as it does after Google (one shared path in the hook).
- [ ] **Step 3:** Run `npx jest src/auth src/screens/sign-in`. Expected: FAIL → implement → PASS. Use the native `AppleAuthenticationButton` (white style on our black screen, at least 44 pt high), above Google and of equal size.
- [ ] **Step 4:** All checks, `npm run e2e`, and the `ui-ux-pro-max` pre-delivery checklist on the sign-in screen at text sizes 1× and 1.5×.
- [ ] **Step 5:** With the account: add the bundle id to the Apple provider in the cloud project (`config push`, as in Task 5). The check on a real phone happens on the first TestFlight build (Task 8).
- [ ] **Step 6:** Suggested commit: `feat(mobile): sign in with Apple`.

### Task 7: EAS Build, Update and the release workflow (gates: Expo, Apple, Sentry, PostHog)

**Files:** Create `eas.json`, `.eas/workflows/release.yml`. Modify `app.json`, `package.json`, `docs/release.md`.

**Interfaces:** Produces `npx eas-cli@latest workflow:run .eas/workflows/release.yml`, run in `apps/mobile`.

- [ ] **Step 1:** The owner runs `eas login`. Then `npx eas-cli@latest init`, `npx expo install expo-updates`, `npm run licenses`. In `app.json` set `runtimeVersion: { "policy": "fingerprint" }` (Review Focus 5) and `updates.url`. Keep the default launch behaviour: the app starts at once with what it has, also offline, and applies an update at the next start.
- [ ] **Step 2:** `eas.json`:

```json
{
  "cli": { "version": ">=28.5.0", "appVersionSource": "remote" },
  "build": {
    "e2e": {
      "withoutCredentials": true,
      "environment": "preview",
      "ios": { "simulator": true },
      "env": {
        "EXPO_PUBLIC_SUPABASE_URL": "http://127.0.0.1:54331",
        "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY": "e2e",
        "SENTRY_DISABLE_AUTO_UPLOAD": "true"
      }
    },
    "production": { "distribution": "store", "environment": "production", "channel": "production", "autoIncrement": true }
  },
  "submit": { "production": { "ios": { "ascAppId": "<from App Store Connect>" } } }
}
```

- [ ] **Step 3:** The owner sets the `production` variables in EAS: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_POSTHOG_KEY`, `SENTRY_ORG`, `SENTRY_PROJECT`, and `SENTRY_AUTH_TOKEN` with visibility `sensitive`. `npx eas-cli@latest env:list --environment production` shows all seven names. `EXPO_PUBLIC_E2E` must not be there.
- [ ] **Step 4:** The owner creates the app in App Store Connect and runs `eas credentials` once for signing and the submit key.
- [ ] **Step 5:** Write `release.yml` from Expo's "Deploy to production" example, iOS only, `workflow_dispatch` only, with an input `message`. Jobs:

| Job | Runs when | Does |
| --- | --- | --- |
| `build_e2e`, `smoke` | always | profile `e2e`, then a `maestro` job with `.maestro/smoke.yml` |
| `fingerprint`, `find_build` | `smoke` passed | looks for a production build with the same native code |
| `build`, `testflight` | none found | production build, then TestFlight, internal group "Nội bộ" |
| `update` | one found | custom job: `eas update --channel production --environment production --platform ios --message …`, then `npx @sentry/expo-upload-sourcemaps dist` |

- [ ] **Step 6:** `npx expo-doctor` reports no problem. All checks and `npm run e2e` pass. Suggested commit: `feat(mobile): EAS builds, updates and a release workflow`.

### Task 8: First beta release

**Files:** Modify `docs/release.md`, `docs/spec.md` (section 11 status), the roadmap row 4.

- [ ] **Step 1:** On a clean, merged `develop`: `npm run e2e`, then the release workflow, after the owner's yes. Expected: a build reaches TestFlight. (The workflow has no `smoke` job any more, see D3.)
- [ ] **Step 2: The owner's phone.** Check what no simulator could:
  - sign in with Apple, then with Google; create a plan; delete the account;
  - the icon, VoiceOver on sign-in and create-plan, text size 1.5× on Today and Plan (open since Plan 3b);
  - airplane mode at launch: the app opens and offers to try again.
- [ ] **Step 3: Monitoring.** From a temporary local Release build with the real DSN, never committed: throw a JavaScript error and call `Sentry.nativeCrash()`, both right after saving a result. Expected in Sentry: both arrive, the JavaScript one with readable file names; neither contains the result, a query string, a user or an IP address. In PostHog: the three events arrive from the phone, with no person profile and no IP address.
- [ ] **Step 4: Update drill.** Change one visible string and run the release workflow. Expected: no new build; the phone shows the text on the second start. Then add a native setting in a scratch branch and compare `npx eas-cli@latest fingerprint:compare`: the runtime differs, so this build would not receive that update. Roll the drill back with `eas update:rollback` and write the command in `docs/release.md`.
- [ ] **Step 5: External testers.** Gate: the legal reading is done and its changes are released. The owner fills in TestFlight's test information (description, `paceplanapp@gmail.com`, the privacy URL). In the review notes: sign-in is only Apple or Google, so the reviewer can use their own Apple ID. Submit for Beta App Review, then invite 5–10 runners.
- [ ] **Step 6:** Complete `docs/release.md`: how to release, how to roll back, what to look at each week (Sentry issues, the spec 12 numbers in PostHog, whether Supabase is paused), and that a TestFlight build expires after 90 days. Suggested commit: `docs: release guide and M1 status`.

---

**Not in this plan:**
- The public App Store release. Before it: revoke the Apple token when an account is deleted (Apple requires it; a fresh Apple sign-in at deletion gives the code, so no schema change is needed), screenshots, and the privacy label.
- The runner interviews and the question "do the app's paces feel right?" (spec 12): the owner's talks, no code.
- Performance tracing, session replay, push notifications, and an error screen for crashes while rendering.
- Apple Health sync (Plan 5), which needs its own design first.
