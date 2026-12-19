# Release guide

## Cloud Supabase

The app on runners' phones uses the Supabase project `pace-plan` (Sydney, Free plan). Set up and checked on 2026-12-19: a Google sign-in, a saved plan and an account deletion, after which no row and no user was left.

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
3. `npx supabase db push --remote`
4. `npx supabase migration list --remote` shows every migration on both sides.
5. `npx supabase db diff --remote` shows only `rls_auto_enable` and its event trigger `ensure_rls`. They come with the cloud project: Supabase turns RLS on for new tables.
6. `npx supabase db advisors --remote --type security` reports no table without RLS. Three warnings are known: two for `rls_auto_enable`, and one for `create_plan`, which is `security definer` on purpose and only for signed-in users.

### The `delete-account` function

```bash
npx supabase functions deploy delete-account
```

A call without a token must answer 401:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<project ref>.supabase.co/functions/v1/delete-account
```

### Sign-in settings

Push only `supabase/cloud/supabase/config.jsonc`, never `supabase/config.jsonc`: the second one describes the local stack and would change settings that have nothing to do with sign-in. The Google client id and secret come from `supabase/.env` (gitignored).

```bash
(set -a; . supabase/.env; set +a; npx supabase config diff --workdir supabase/cloud)
(set -a; . supabase/.env; set +a; npx supabase config push --workdir supabase/cloud)
```

Without `--workdir supabase/cloud`, the full local file would go to the cloud. In the diff, `remote_only` settings stay as they are. Stop if anything else than the change you want is listed.

- **Google:** the OAuth client in Google Cloud needs the redirect URI `https://<project ref>.supabase.co/auth/v1/callback`. While its consent screen is in "Testing", only the listed test users can sign in.
- **Apple:** native sign-in, so the bundle id is the client id and there is no secret to renew.

### Free plan

Supabase pauses a Free project after 7 days of low activity. It emails the owner about a week before; opening the project in the dashboard prevents it, and **Resume project** brings it back within 90 days. If sign-in stops working for everyone, look at the dashboard first. There are no daily backups: `npx supabase db dump --remote --data-only -f <file outside the repo>` saves the runners' data by hand.
