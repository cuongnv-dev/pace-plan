# Release guide

## Cloud Supabase

The app on runners' phones uses the Supabase project `pace-plan` (Sydney, Pro plan since 2026-12-28). Set up and checked on 2026-12-19: a Google sign-in, a saved plan and an account deletion, after which no row and no user was left.

`db` and `migration` commands use the **local** database unless they get `--remote`. Never run `test:db`, `test:functions` or the E2E flows against the cloud: they create and delete accounts.

Once per computer, from the repo root:

```bash
npx supabase login
npx supabase link --project-ref <project ref>
npx supabase link --project-ref <project ref> --workdir supabase/cloud
```

The project ref is in the dashboard's URL.

### A new migration

1. `npm run test:db` and `npm run test:functions` pass on the local stack.
2. `npx supabase db push --remote --dry-run` lists only the new files.
3. A migration with new checks or unique indexes: look for stored rows that break them (for `20261221142110_value_checks.sql`, the two queries below).
4. `npx supabase db push --remote`
5. `npx supabase migration list --remote` shows every migration on both sides.
6. `npx supabase db diff --remote` shows only `rls_auto_enable` and its event trigger `ensure_rls`. They come with the cloud project: Supabase turns RLS on for new tables.
7. `npx supabase db advisors --remote --type security` reports no table without RLS. Three warnings are known: two for `rls_auto_enable`, and one for `create_plan`, which is `security definer` on purpose and only for signed-in users.

Before `20261221142110_value_checks.sql`, both queries must return no row in the SQL editor of the cloud project. They only read. With such a row the push fails and changes nothing: stop and ask the owner what happens to the row.

```sql
-- Results stored twice, and results that two VDOT entries point to.
select 'result' as what, min(id) as id, count(*) from public.results
group by user_id, distance_m, duration_s, result_date, source, bad_conditions having count(*) > 1
union all
select 'vdot of result', result_id, count(*) from public.vdot_history
where result_id is not null group by result_id having count(*) > 1;
```

```sql
-- Values the new checks refuse: NaN, Infinity, and days without end.
select 'results' as what, id::text from public.results where not (distance_m < 'Infinity' and isfinite(result_date))
union all
select 'run_logs', id::text from public.run_logs where not (distance_m < 'Infinity' and isfinite(run_date) and isfinite(started_at))
union all
select 'plans', id::text from public.plans where not (peak_km < 'Infinity' and max_long_run_km < 'Infinity')
union all
select 'planned_sessions', id::text from public.planned_sessions where not isfinite(session_date)
union all
select 'vdot_history', id::text from public.vdot_history where not vdot < 1000
union all
select 'profiles', user_id::text from public.profiles where not weight_kg < 1000;
```

### The `delete-account` function

```bash
npx supabase functions deploy delete-account
```

A call without a token must answer 401:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<project ref>.supabase.co/functions/v1/delete-account
```

It answers 401 only when Supabase Auth refuses the token, and 503 when Auth itself fails: then the runner stays signed in and can try again.

For an account that signs in with Apple the app first asks Apple for a fresh code, and the function uses it to revoke the Apple token before it deletes the user (Apple asks for this). If Apple fails, or a secret below is missing, the account is deleted all the same and the function log says `Apple token not revoked` (owner 2026-12-22).

The secrets come from the "Sign in with Apple" key in the Apple Developer portal (Certificates, Identifiers & Profiles > Keys, primary App ID `com.cuongnv.paceplan`). Apple lets you download the `.p8` file once: keep it outside the repo. Only the owner types this, with their own file and ids:

```bash
npx supabase secrets set APPLE_KEY="$(cat <path to AuthKey_….p8>)" APPLE_KEY_ID=<key id> APPLE_TEAM_ID=<team id>
```

Check on a phone: delete a test account made with Apple. PacePlan is then gone from Settings > your name > Sign in with Apple, and the function log has no such line.

### Sign-in settings

Push only `supabase/cloud/supabase/config.jsonc`, never `supabase/config.jsonc`: the second one describes the local stack and would change settings that have nothing to do with sign-in. The Google client id and secret come from `supabase/.env` (gitignored).

```bash
(set -a; . supabase/.env; set +a; npx supabase config diff --workdir supabase/cloud)
(set -a; . supabase/.env; set +a; npx supabase config push --workdir supabase/cloud)
```

Without `--workdir supabase/cloud`, the full local file would go to the cloud. In the diff, `remote_only` settings stay as they are. Stop if anything else than the change you want is listed.

- **Google:** the OAuth client in Google Cloud needs the redirect URI `https://<project ref>.supabase.co/auth/v1/callback`. While its consent screen is in "Testing", only the listed test users can sign in.
- **Apple:** native sign-in, so the bundle id is the client id and there is no secret to renew.

### Auth audit log

Supabase Auth can write an audit log, with emails, into the database (`auth.audit_log_entries`), and account deletion does not clean it. It is off in our project (checked 2026-12-19: 0 rows after a sign-up and a deletion). Keep Authentication > Audit Logs > "Write audit logs to the database" off: with it on, the sentence "xóa dữ liệu khỏi cơ sở dữ liệu ngay" on the privacy page becomes false. See https://supabase.com/docs/guides/auth/audit-logs.md.

### Pro plan

The organization went from Free to Pro on 2026-12-28, paid by a $75 credit that expires on 2027-03-31. The fourth month (from about 2027-03-28) is charged to the owner's card, $25 a month: decide around 2027-03-20 to keep Pro or go back to Free. The Spend Cap is on by default. The project still runs on Nano compute; Micro costs nothing more but restarts the database for about a minute, so it waits until Apple has approved 1.0.0.

Pro never pauses the project and makes daily backups, kept 7 days. Back on Free, Supabase pauses a project after 7 days of low activity (it emails the owner before; **Resume project** in the dashboard brings it back) and makes no backups. If sign-in stops working for everyone, look at the dashboard first.

`npx supabase db dump --remote --data-only -f <file outside the repo>` copies the runners' data by hand, also the data of runners who later delete their account. So the rule is to keep no copy (owner 2026-12-21). The privacy page ("Lưu trong bao lâu") promises that data stays in a backup for at most 30 days: delete the file within 30 days after the dump. The number is [CHOSEN]: the owner gave none.

## Release with EAS

One workflow, started by hand, does the release: `apps/mobile/.eas/workflows/release.yml`. It never runs on a push.

Before you start:

1. `npm test`, `npm run typecheck` and `npm run lint` pass, and `npm run e2e --workspace apps/mobile` passes on your Mac with the local Supabase running (both flows: signed out and signed in). **Nothing else runs them:** the workflow has no test step, because Maestro jobs on EAS need a paid plan (owner, 2026-12-19), so a release started without this check goes out untested. The flows use an invented run instead of Apple Health, so sync with a real watch is checked on a phone. `npm run e2e` reuses an existing `ios/` folder: after a native change (a package, `app.json`), run `npx expo prebuild --platform ios --clean` in `apps/mobile` first, or the build tests the old native code.
2. Everything is committed, and you are on an up-to-date `develop`. The command uploads whatever is checked out, so start from a clean tree.
3. A new database migration goes to the cloud before the app that needs it (see "Cloud Supabase", "A new migration"). With the new app on an unmigrated database, Today and Plan show the load error for everyone who has a plan.
4. `npm run e2e` needs Maestro and one booted iPhone simulator.

Then, in `apps/mobile`:

```bash
npx eas-cli@latest workflow:run .eas/workflows/release.yml -F message="What changed, in one line"
```

The message is shown on the build or update in the Expo dashboard. Testers do not see it: the "What to test" note needs a paid plan, so type it by hand in App Store Connect if you want one.

### What the workflow decides

1. It computes the fingerprint: a hash of everything native (Expo SDK, native packages, `app.json`). It looks for a `production` build with the same hash.
2. **No such build:** the native code changed. It builds `production` and sends the build to TestFlight. The internal group "Nội bộ" gets every build by itself.
3. **A build exists:** only JavaScript changed. It publishes an update to the `production` channel, then uploads source maps to Sentry. The update is published first: if the upload fails, the job fails but the update is already live.

**Check before the first run:** `ascAppId` is in `eas.json`. The workflow cannot see whether a build reached TestFlight. If `build` succeeds and `testflight` fails, the next run finds that build and publishes an update: the run is green and no tester has the app. The same happens after a manual `production` build. If `testflight` fails:

- A temporary error: re-run the same run from its failed jobs (Expo dashboard, "Re-run from failed jobs").
- A wrong `eas.json`: fix it, then send the build that already exists: `npx eas-cli@latest submit --platform ios --latest --profile production` (from `apps/mobile`).
- Do not start the workflow again until that build is in TestFlight. `npx eas-cli@latest submit:status --platform ios` lists the builds that are.

Why the fingerprint: `runtimeVersion` is the fingerprint, so an update only reaches builds with the same native code. An older build never gets JavaScript that needs native code it lacks. The fingerprint does not change when only JavaScript changes (checked: same hash after editing `src/` and `packages/core`). It does change with a native package, most of `app.json`, or the `scripts` block of `apps/mobile/package.json`. It does **not** change when you raise `version` or `ios.buildNumber` in `app.json` (`@expo/fingerprint` removes both), so a new version number alone never makes a new build.

To force a new build when the fingerprint is the same (for example a TestFlight build expires after 90 days), build and send it by hand, from `apps/mobile`:

```bash
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform ios --latest --profile production
```

The app starts at once with the bundle it has, also offline. It looks for an update at launch and when it comes back to the front (see "What the app sends to Expo"), and downloads it in the background. Then Today shows "Có bản mới"; its button "Cập nhật" restarts the app into the update. An update nobody taps runs at the next start.

EAS raises the build number by itself (`appVersionSource: remote`). The `node` version in `eas.json` is pinned because EAS does not read `.nvmrc`; keep it on the same major version as `.nvmrc` (which CI reads) and `engines` in the root `package.json`.

### The first release with Apple Health

The app reads and writes the new columns of `run_logs` (`supabase/migrations/20261219144942_run_sync.sql`), so the order matters. The owner gives a yes before each cloud step: the migration, the build and the submit. The release workflow builds and submits in one run, so get both yeses before you start it.

1. In the SQL editor of the cloud project, `select count(*) from public.run_logs;` must answer 0. If it is above 0, stop and ask the owner. The migration adds required columns without a default, so with rows in the table it fails and changes nothing.
2. Push the migrations ("A new migration" above). `20261220082500_size_limits.sql` goes with it: it limits the size of a plan and of `run_logs.notes`.
3. Start the release workflow. Expect a new build, not an update: the HealthKit module is native code.

A new native capability (HealthKit here) needs a new provisioning profile, and the workflow cannot make one: the build fails with "Provisioning profile doesn't include the HealthKit capability". The owner runs `npx eas-cli@latest build --platform ios --profile production` once, from `apps/mobile`, and signs in to Apple: EAS turns the capability on and renews the profile. Done for HealthKit on 2026-12-20.

App Store Connect refuses a build without `NSHealthUpdateUsageDescription` (build 3, 2026-12-20), although the app never asks to write. So `apps/mobile/modules/health-runs/app.plugin.js` sets it to "PacePlan không ghi dữ liệu nào vào Apple Health." (owner, 2026-12-20).

What App Store Connect must say, typed by hand:

- **The App Store description and the TestFlight notes** say that the app uses Apple Health. Apple requires it. For example: "PacePlan đọc các buổi chạy từ Apple Health (quãng đường, thời gian, giờ bắt đầu, giờ kết thúc, nhịp tim trung bình) để đối chiếu với giáo án. PacePlan không ghi gì vào Apple Health."
- **The privacy label** lists Fitness and Health, and Photos or Videos for the profile picture that comes with a Google sign-in: linked to the user, for app functionality, not for tracking. `ios.privacyManifests` in `app.json` says the same; keep the two in step.

Before external testers get this build, the legal reader sees the new privacy text (heart rate and runs stored in Sydney).

**Check on a phone,** with runs from a real watch. None of these is done yet:

- [ ] Connect. The runs since the plan's first day arrive with the watch's km, time and heart rate.
- [ ] On a fresh install, refuse all access: the app says it found no runs and where to turn access on. Allow it in Settings and sync: the runs come.
- [ ] The same, but refuse only workouts, then allow them in Settings and sync: the old runs come.
- [ ] Allow only "Past 30 Days" first. Later change it to all data in Settings, then tap "Đồng bộ ngay": the older runs arrive.
- [ ] Turn off only distance, then sync a watch run. Note whether its km arrive: on the simulator they did, for a workout typed into Health.
- [ ] Record or import a run and open the app again: it is in the list of Today and, alone that day, tied to the session. Delete it in Health: it leaves PacePlan after the next sync.
- [ ] Two runs on a session's day: none is tied. Pick one in the session detail; it stays after the next sync.
- [ ] A run that both the watch app and Strava wrote appears once.
- [ ] The same with a pause of 30 minutes or more in the run: still once, and its time leaves the pause out.
- [ ] Turn on airplane mode during a sync, then go online: nothing is missing or doubled.
- [ ] Sentry and PostHog show no km, time, heart rate or date.

### The App Store page

Texts, review notes and decisions: `docs/superpowers/plans/2026-12-22-plan-7-app-store-release.md`. The screenshots are in `docs/app-store/` (1320 x 2868, iPhone 18 Pro Max, an invented runner). They show neither "VDOT" nor "Jack Daniels": the store page does not use those names (owner 2026-12-22). To take them again, run `.maestro/qa/store.yml` on the build of `npm run e2e`, with the status bar set by `xcrun simctl status_bar <udid> override --time 9:41`; Maestro saves them under `~/.maestro/tests/`. The images with a title and a phone frame are in `docs/app-store/framed/` (`large` and `medium`, one per slot of App Store Connect); `docs/app-store/frame.sh` makes them again, and the titles are in `frame.html`. The same script makes `framed/header.png` (from `header.html`) for the Header slot and `framed/search.png` (from `search.html`) for Search Results.

### What the owner did once

- **Apple:** signing credentials and an App Store Connect API key for submit, with `npx eas-cli@latest credentials` (from `apps/mobile`). Passwords and keys are entered by the owner only.
- **The app in App Store Connect,** and in it the internal TestFlight group **Nội bộ**, with automatic distribution **on**. Do not name the group in a submit: Apple answers "Builds cannot be assigned to this internal group" and the job fails after the upload, although testers have the build (build 4, 2026-12-20).
- **`ascAppId`:** the app's Apple ID, in App Store Connect under App Information. It is in `apps/mobile/eas.json` (`submit.production.ios`); it is not secret. Without it the TestFlight job cannot run.
- **Variables** in the EAS environment `production` (`npx eas-cli@latest env:list --environment production` lists them): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_POSTHOG_KEY`, `SENTRY_ORG`, `SENTRY_PROJECT`, and `SENTRY_AUTH_TOKEN` with visibility `sensitive`. `EXPO_PUBLIC_E2E` must not exist there: it opens the E2E sign-in.

The fingerprint job, `get-build` and the production build must use the same environment and profile (`production`). If you change one, change all, or no build is ever found and every release becomes a new build.

### Reading "auto-match" (spec 12)

The app ties the only run of a session's day to the session when it loads the data, and does not store that. Only the runner's own picks are in `run_logs`. PostHog gets no run data, so the number comes from the SQL editor of the cloud project: of the runs that were alone on a session's day, the share the runner did not release.

```sql
select count(*) as tied,
       round(100.0 * count(*) filter (where not r.free_run) / nullif(count(*), 0)) as kept_percent
from public.run_logs r
join public.plans p on p.user_id = r.user_id and p.status = 'active'
join public.planned_sessions s on s.plan_id = p.id and s.session_date = r.run_date
where not exists (
  select 1 from public.run_logs o
  where o.user_id = r.user_id and o.run_date = r.run_date and o.id <> r.id
);
```

The target is 70% or more. Days with several runs are left out: there the runner chooses. The PostHog event `session_matched` counts only those choices.

### What the app sends to Expo

A release build asks `https://u.expo.dev/<project id>` for an update at every launch, and, while the runner is signed in, when the app comes back to the front an hour or more after the last look (after a failed look: at the next return). The request holds the platform, the runtime version (the fingerprint), the id of the running update and of the embedded one, the ids of updates that failed to start, a random id of this install (`EAS-Client-ID`, kept in the app's settings, gone when the app is deleted), the channel, and, after a crash at start, the text of the fatal error (a JavaScript error or a native exception) cut to 1024 characters. Expo also sees the IP address. That error text is not scrubbed: never put entered values in an error message (`assertIsoDate` names no date for this reason).

`updates.requestHeaders` in `app.json` is applied after `EAS-Client-ID` and `Expo-Fatal-Error`, so an app can override them. We keep the defaults: it is untested against Expo's server, and the id drives gradual rollouts. Debug builds (`npm run ios`) send nothing: expo-updates is off in them.

The text the runner reads is in the sections "Báo lỗi và thống kê" and "Cập nhật ứng dụng" of `apps/mobile/src/content/pages.ts`; keep it in step with this list. What Expo stores: <https://docs.expo.dev/eas-update/store-privacy-declarations.md>.
