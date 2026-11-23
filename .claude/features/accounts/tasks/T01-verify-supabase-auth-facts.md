# T01: Verify Supabase Auth facts locally

Feature: accounts
Status: done <!-- todo → in-progress → done | blocked -->
Model: opus <!-- judging GoTrue's behaviour (hook coverage, payload fields that can tell admin creation apart, trigger privileges) and deciding H1/H2a/H2b needs judgment -->
Depends on: none
Parallel group: A (first; every other task depends on it)
Covers: plan *Verdicts* (A9, A10, R39, photo fields, R24, R8, A12, R14); AT11 (local part)

## Goal
This file's *Notes* end up holding a dated record of each fact below, observed on a local Supabase stack (CLI v3.1.0, GoTrue v2.197.0), plus the hook variant (H1, H2a or H2b) and any **plan corrections** (column names, field names, `scopes`). Then either everything is compatible with the plan (`Status: done`) or building stops (`Status: blocked`).

**Commit only this file.** Temporary experiments are allowed: SQL run by hand in the local database, a temporary edit of `supabase/config.toml`, and scratch scripts in the session scratchpad. Revert every one before committing (`git status` must show only this file). Never touch a hosted project. Use only fake emails such as `t01-<random>@example.invalid`.

## Context to read first
- `CLAUDE.md`: *Cloud sessions → Database*, *Commands → Database*
- `.claude/features/accounts/spec.md`: R6, R8, R13–R15, R24, R26, R39, A3, A8–A12
- `.claude/features/accounts/plan.md`: *Verdicts*, *Data model* (Migration 1), P4, P6, P14
- `scripts/cloud-supabase.sh` (starts db, auth and kong) and `supabase/config.toml`

## Design (copied from plan.md)
Hook variants:
- **H1:** allow when `event.user.app_metadata.provider = 'google'` and `event.user.is_anonymous` is not true; reject the rest with `{"error":{"http_code":403,"message":"Sign-ups are closed."}}`. Correct only if admin creation does **not** call the hook.
- **H2a:** H1 plus "allow when <field only admin creation produces>".
- **H2b:** H1 plus "allow when `app_metadata.created_by = 'owner'`". The owner then uses a script, not the dashboard (user question 2).

Facts to establish (F#):
- **F1 (A9):** does `POST /auth/v1/admin/users` (secret key; body `{"email","password","email_confirm":true}`, which is what the dashboard's Add user sends) invoke `before_user_created`? Capture the full hook payload for it and for a public `POST /auth/v1/signup` (publishable key). Compare `app_metadata`, `email_confirmed_at`, `confirmed_at`, `metadata.*`. Does `app_metadata` passed to admin create (`{"created_by":"owner"}`) appear in the payload?
- **F2 (A9):** with a hook implementing the chosen variant, these direct calls with the publishable key must fail and create no user:
  - `POST /signup` (email+password);
  - `POST /signup` with `{}` or `{"data":{}}` (anonymous; also disabled by config);
  - `POST /otp` `{"email":…, "create_user": true}`;
  - `POST /otp` `{"phone":"+15555550100"}`;
  - `GET /authorize?provider=github`.

  The admin create path must still succeed for the chosen variant.
- **F3 (A12):** with `minimum_password_length = 12`, admin create with an 8-char password: rejected or accepted?
- **F4 (R24/R26):**
  - Sign the same password user in twice (`/token?grant_type=password`), giving A and B.
  - `POST /logout?scope=global` with A's access token. Then `GET /user` with B's (unexpired) access token → expect 401/403 (`session_not_found` or similar). Record status and error code.
  - Repeat with `scope=local` (A's token rejected, B still OK).
  - After `DELETE /admin/users/{id}`: `GET /user` with a still-valid token → rejected.
- **F5 (R8, P14):**
  - Temporarily enable `[auth.external.google]` with dummy `client_id = "dummy.apps.googleusercontent.com"` and `secret = "dummy"`, then restart auth.
  - `curl -s -o /dev/null -w '%{redirect_url}' 'http://127.0.0.1:55321/auth/v1/authorize?provider=google&redirect_to=http://localhost:3000/account/google/callback&code_challenge=<43 chars>&code_challenge_method=s256'`.
  - Record the `scope` parameter exactly. Is `openid` present?
  - Also: does GoTrue start (and serve other routes) when the Google `client_id`/`secret` come from **unset** `env(...)` variables?
- **F6 (photo fields, R13):** record GoTrue v2.197.0's column names for `auth.users` (`raw_user_meta_data`, `raw_app_meta_data`, `is_anonymous`, `last_sign_in_at`), `auth.identities` (`identity_data`, `provider`, `provider_id`, `user_id`, `email`), and `auth.flow_state` (all columns, including `provider_access_token`, `provider_refresh_token`, and which are NOT NULL). Read GoTrue's Google provider claim mapping if available (the image's source isn't shipped, so rely on public docs) and record the keys it writes (`avatar_url`, `picture`, `full_name`, `name`, …).
- **F7 (privileges):** as role `postgres`, can you `create trigger … before insert or update on auth.users / auth.identities / auth.flow_state … execute function public.<fn>()`? Does the trigger fire when the writer is `supabase_auth_admin` (`set role supabase_auth_admin; insert …`)? Do it inside `begin; … rollback;`.
- **F8 (R39):** does local GoTrue rate-limit by `X-Forwarded-For`? Send 31 failing `/token?grant_type=password` calls with `X-Forwarded-For: 203.0.113.1`, then one with `203.0.113.2`. Record which get 429. This is informational: hosted keying is by the gateway's view of our server.
- **F9 (A8, informational):** can't be tested without Google. Record the GoTrue docs' statement on automatic identity linking and its verified-email condition, with URL and date.

Stop conditions (`Status: blocked`, explain, list decisions with 2–4 options):
- No variant can tell public email sign-up from admin creation, **and** `app_metadata` set through the admin API doesn't reach the hook payload (so H2b is impossible too). Spec open question 1 then goes to the user.
- Triggers on `auth.users` can't be created by `postgres`, or don't fire for `supabase_auth_admin`.
- F4 shows that `GET /user` still accepts a token whose session was signed out globally (R24 then needs a different design).

Not a stop: different column names, the `scope` string, F3 either way, F8 either way, Google config needing `enabled = false`. Record those as **plan corrections**.

## Files
- Modify: this file only (`Status`, *Notes*).

## Steps
1. `bash scripts/cloud-supabase.sh` (cloud) or `npx supabase start` (local). Get the keys from `npx supabase status -o env` (`API_URL`, `PUBLISHABLE_KEY`, `SECRET_KEY`, `DB_URL`).
2. For F1: create a capture function in the local DB by hand:
   ```sql
   create table public.t01_hook_log (payload jsonb, at timestamptz default now());
   create function public.t01_hook(event jsonb) returns jsonb language plpgsql as $$ begin insert into public.t01_hook_log(payload) values (event); return '{}'::jsonb; end $$;
   grant usage on schema public to supabase_auth_admin; grant all on public.t01_hook_log to supabase_auth_admin; grant execute on function public.t01_hook(jsonb) to supabase_auth_admin;
   ```
   Point `[auth.hook.before_user_created]` at `pg-functions://postgres/public/t01_hook` temporarily and restart (`npx supabase stop && npx supabase start` or the cloud script). Call admin create and public signup, then read `t01_hook_log`.
3. Decide H1 / H2a / H2b. Replace the capture function with the chosen rule and run F2.
4. Run F3–F8 with `curl`, and `psql "$DB_URL"` for F6 and F7.
5. Drop the temporary objects (`drop function public.t01_hook…; drop table public.t01_hook_log;`), `git checkout supabase/config.toml`, and confirm `git status` shows only this file.
6. Write *Notes*: a table of F#, observed result, evidence (status code / payload excerpt with emails redacted), and plan impact. Then a *Plan corrections* list, then the chosen variant with the exact SQL condition for T02.

## Tests
No automated tests (verification task). Every F# row in *Notes* must have an observed result or "not testable here" with the reason.

## Done when
- [x] Every F1–F9 row filled; the variant chosen with its exact SQL condition
- [x] Temporary DB objects dropped; `git status` shows only this file changed
- [x] One commit on the feature branch: `T01: Verify Supabase Auth facts locally`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Writing the real migration (T02), any app code, any hosted call.

## Notes / blocked reason
Observed 2026-11-22 on a local stack in a cloud VM: Supabase CLI 3.1.0, `public.ecr.aws/supabase/gotrue:v2.197.0`, `postgres:17.11.0.018`. Emails were `t01-<word>-<random>@example.invalid` only (redacted below). No hosted project was touched. "Source" means GoTrue's public source at tag `v2.197.0` (`github.com/supabase/auth`, read 2026-11-22), used where the VM couldn't observe something.

**Verdict: compatible with the plan. Variant H1.** None of the stop conditions hold.

### Facts
| F# | Observed result | Evidence | Plan impact |
|---|---|---|---|
| F1 (A9) | **Admin create does not call `before_user_created`.** With a capture hook enabled, `POST /admin/users` (secret key, `email`, `password`, `email_confirm: true`) → 200, also with `app_metadata: {"created_by":"owner"}` and with no password. Neither logged a hook payload. Public `POST /signup` (publishable key) → hook called once. `POST /invite` (admin) **does** call the hook, with the same payload shape as a public sign-up. | Only payload logged for signup: `{"user":{"id":…,"aud":"authenticated","role":"","email":"<email>","phone":"","created_at":"0001-01-01T00:00:00Z","updated_at":"0001-01-01T00:00:00Z","identities":[],"app_metadata":{"provider":"email","providers":["email"]},"is_anonymous":false,"user_metadata":{}},"metadata":{"name":"before-user-created","time":…,"uuid":…,"ip_address":"172.18.0.1"}}`. There's no `email_confirmed_at` / `confirmed_at` in the payload at all. Source: `internal/api/admin.go` has no `triggerBeforeUserCreated` call; `signup.go` and `invite.go` have one each. External (OAuth) callbacks call `triggerBeforeUserCreatedExternal`, which runs the hook **only** when `DetermineAccountLinking` decides `CreateAccount` (an existing Google identity or a link to an existing user skips it), with `app_metadata.provider` = the provider name (`google`). | **H1**. The dashboard's **Add user** works. Its **Invite user** would be refused ("Sign-ups are closed."), which is fine because the plan never uses invites (owner note for T13). |
| F2 (A9) | With the H1 rule as the hook: every public call failed and created no user. Admin create still succeeded. | `POST /signup` email+password → 403 `{"code":403,"error_code":"unknown","msg":"Sign-ups are closed."}`. `POST /signup` `{}` and `{"data":{}}` → 422 `anonymous_provider_disabled` (config, before the hook). `POST /otp` email + `create_user: true` → 403 "Sign-ups are closed.". `POST /otp` phone → 400 `phone_provider_disabled`. `POST /magiclink` (extra) → 403 "Sign-ups are closed.". `GET /authorize?provider=github` → 400 `validation_failed` "provider is not enabled". Admin create → 200. Afterwards `auth.users` held only the admin-created address, with no phone or anonymous rows. | As designed. Note: the hook's 403 comes back with `error_code: "unknown"`. |
| F3 (A12) | `minimum_password_length = 12` **applies to admin create**: an 8-char password → 422. | `{"code":422,"error_code":"weak_password","msg":"Password should be at least 12 characters.","weak_password":{"reasons":["length"]}}`. Public signup gives the same 422, before the hook runs. | A12 holds. |
| F4 (R24/R26) | Global sign-out ends every session at once. Local sign-out ends only its own. Deletion ends all. | Two password sign-ins A and B, both `GET /user` 200. `POST /logout?scope=global` with A → 204. Then `GET /user` with A **and** B (unexpired) → **403** `{"code":403,"error_code":"session_not_found","msg":"Session from session_id claim in JWT does not exist"}`. With fresh A, B: `scope=local` with A → 204, A → 403 `session_not_found`, B → 200. `DELETE /admin/users/{id}` → 200, then B → **403** `{"error_code":"user_not_found","msg":"User from sub claim in JWT does not exist"}`. | R24 design holds. Rejections are **403** (not 401), with codes `session_not_found` / `user_not_found`. T07/T08's "invalid sign-in → signed out" vs "couldn't check" split (R43) should treat these 403s as invalid. |
| F5 (R8, P14) | **Scope: not observable live here.** The local auth container must fetch `https://accounts.google.com/.well-known/openid-configuration`, and the VM's TLS-intercepting proxy makes that fail: `/authorize?provider=google…` → 400 `"Unsupported provider: Get \"https://accounts.google.com/.well-known/openid-configuration\": tls: failed to verify certificate: x509: certificate signed by unknown authority"`. I tried to install the proxy CA in the container, and permission was denied. **From source** (`internal/api/provider/google.go`), the Google scopes are `[]string{"email","profile"}` plus any `scopes` query value split on commas. The URL is built by `oauth2.Config.AuthCodeURL`, so the request is `scope=email profile`, **with no `openid`**. **Unset `env(...)` credentials:** GoTrue starts healthy. The CLI passes the literal strings `env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)` / `env(…_SECRET)` as the values. `/health` → 200, `/settings` → `external.google: true`, `email: true`, and other routes work. | Source and observed container env (values shown as their literal `env(...)` text). | **Plan correction (P14):** T08 passes `scopes: "openid"` to `signInWithOAuth`, giving `email profile openid`. Re-check the real authorize URL on production (P-check in T13), and locally with real credentials. Committing `enabled = true` with `env(...)` values is OK. Locally without the vars, the Google button goes to Google with a bogus client id, so Google shows its own error page. |
| F6 (R13, R14) | Column names match the plan. | `auth.users`: `raw_user_meta_data` jsonb NULL-able, `raw_app_meta_data` jsonb NULL-able, `is_anonymous` boolean **NOT NULL**, `last_sign_in_at` timestamptz NULL-able, `email_confirmed_at`, `confirmed_at`, `is_sso_user` NOT NULL, `deleted_at`. `auth.identities`: `provider_id` text NOT NULL, `user_id` uuid NOT NULL, `identity_data` jsonb **NOT NULL**, `provider` text NOT NULL, `last_sign_in_at`, `created_at`, `updated_at`, `email` text (NULL-able), `id` uuid NOT NULL. `auth.flow_state` (all): `id` uuid NOT NULL, `user_id` uuid, `auth_code` text, `code_challenge_method` enum, `code_challenge` text, `provider_type` text NOT NULL, `provider_access_token` text, `provider_refresh_token` text, `created_at`, `updated_at`, `authentication_method` text NOT NULL, `auth_code_issued_at`, `invite_token` text, `referrer` text, `oauth_client_state_id` uuid, `linking_target_id` uuid, `email_optional` boolean NOT NULL. Both token columns are NULL-able, so nulling them is allowed. Google claim mapping (source, `provider/oidc.go` `parseGoogleIDToken` and the `google.go` userinfo fallback, `Claims` JSON tags): `iss`, `sub`, `name`, `picture`, `email`, `email_verified`, `phone_verified`, `full_name` (= name), `avatar_url` (= picture), `provider_id` (= sub), and `custom_claims.hd` when hosted-domain. The admin API also writes `email_verified: true` into `raw_user_meta_data`. | Strip `avatar_url` and `picture` (top level) as planned. `identity_data` is NOT NULL, and `jsonb - text` keeps it non-null. No `picture` is nested under `custom_claims` for Google. |
| F7 (privileges) | `postgres` (not superuser; the auth tables are owned by `supabase_auth_admin`) **can create** `before insert or update … for each row` triggers on `auth.users`, `auth.identities` and `auth.flow_state` (it has TRIGGER, INSERT and UPDATE on all three; no triggers existed on them before). **They fire for `supabase_auth_admin`**: logged in directly as `supabase_auth_admin` (local default password) in `begin … rollback`, inserts and updates on all three tables came out stripped or nulled. Through GoTrue's own writes too: admin create with `user_metadata` `{name, picture, avatar_url}` was stored as `{"name":"N","email_verified":true}`, and admin `PUT` with `picture`/`avatar_url` was stored without them. That worked with `execute` on the trigger function revoked from `public` and never granted to `supabase_auth_admin`, because EXECUTE is checked only at `create trigger`. **But `postgres` cannot `set role supabase_auth_admin`** (`42501 permission denied to set role "supabase_auth_admin"`), and `npx supabase test db` runs as `postgres`, confirmed with a throwaway test file (since deleted). | See the result column. | **Plan correction (T02 pgTAP):** the "fires for GoTrue's role" case can't use `set local role supabase_auth_admin`. Replace it with: insert and update as `postgres`, which has INSERT/UPDATE on the auth tables (stripped). Then assert the trigger is enabled for normal operation (`pg_trigger.tgenabled = 'O'`, `tgtype` before row insert/update) on all three tables. GoTrue-role firing is proven here (F7). Keep the `revoke execute … from public, anon, authenticated`; no grant to `supabase_auth_admin` is needed for trigger functions (harmless if kept). |
| F8 (R39) | **Local GoTrue doesn't rate-limit by IP at all.** All 31 failed `/token?grant_type=password` with `X-Forwarded-For: 203.0.113.1` → 400 `invalid_credentials`. The 32nd with `203.0.113.2` → 400, and one with no header → 400. There was no 429. | Source `internal/api/middleware.go` `performRateLimiting`: "If no rate limit header was set, ignore rate limiting". The local container has no `GOTRUE_RATE_LIMIT_HEADER`. The hook payload's `ip_address` was `172.18.0.1` (the Docker gateway, i.e. kong). Hosted sets that header itself. | Informational. Hosted keying can't be verified locally; the plan's per-email fallback (P7) stands. T03's limit is the only one active in local runs. |
| F9 (A8) | **Not testable here** (needs real Google). Docs: "Supabase Auth automatically links identities with the same email address to a single user… It would also be an insecure practice to automatically link an identity to a user with an unverified email address… when a new identity can be linked to an existing user, Supabase Auth will remove any other unconfirmed identities linked to an existing user." (https://supabase.com/docs/guides/auth/auth-identity-linking, read 2026-11-22). Source (`models/linking.go` `DetermineAccountLinking`): links only if the provider reports the email verified (Google does), to the single non-SSO user with that email → `LinkAccount`, and the hook is skipped. `external.go` then calls `RemoveUnconfirmedIdentities` (which drops the other identities and, for OAuth, the password) **only when `!user.IsConfirmed()`**, i.e. when `email_confirmed_at` is null. | Observed: admin create with `email_confirm: true` sets `email_confirmed_at`. Its email identity's `identity_data.email_verified` is `false`, but that field isn't what `IsConfirmed` checks. | A8 holds **only if** owner-created users are created with **Auto Confirm User** on (`email_confirm: true`). Otherwise a Google sign-in would wipe the tester's password. T13's owner instructions must say so explicitly. Also on link, `UpdateUserMetaData` merges Google's claims into `raw_user_meta_data` (photo stripped by the trigger). |

### Plan corrections
1. **P14 / T08:** GoTrue v2.197.0 requests `email profile` with no `openid` (source; not observed live, see F5). T08 passes `scopes: "openid"`. Add a production check that the authorize URL's `scope` contains `openid email profile` (any order).
2. **T02 pgTAP:** `set local role supabase_auth_admin` is impossible under `supabase test db` (runs as `postgres`). Use writes as `postgres` plus a `tgenabled = 'O'` assertion instead (F7).
3. **T07/T08 (R24/R43):** a revoked or deleted sign-in comes back from `GET /user` as **403** `session_not_found` / `user_not_found`, not 401. Classify those as signed-out, never as "couldn't check".
4. **T13 owner notes:** use dashboard **Add user** with **Auto Confirm User** on (required for linking without the password being wiped, F9). **Invite user** is refused by the hook. The hook's rejection reaches clients as 403 `error_code: "unknown"`, message "Sign-ups are closed.".
5. **Config (T02):** `[auth.external.google] enabled = true` with `env(...)` values is fine when the vars are unset (F5). F3 confirms `minimum_password_length = 12` covers admin-created users.

### Chosen variant: H1
Exact SQL for T02's `public.hook_before_user_created(event jsonb)` body (no H2 branch):
```sql
select case
  when coalesce((event->'user'->>'is_anonymous')::boolean, false)
    then '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb
  when event->'user'->'app_metadata'->>'provider' = 'google'
    then '{}'::jsonb
  else '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb
end
```
This exact rule (inside a plpgsql wrapper that also logged the payload) produced the F2 results.

### Cleanup
- Dropped `public.t01_hook`, `public.t01_hook_log`, the three `t01_*` triggers and `public.t01_strip`.
- Deleted the `t01-*@example.invalid` users.
- Revoked the explicit `usage on schema public` grant I added for `supabase_auth_admin`; it still has usage through `PUBLIC`.
- `git checkout supabase/config.toml` and restarted the stack (hook off, min length 6 again).
- The throwaway pgTAP file is deleted, and the downloaded GoTrue source and binary are only in the session scratchpad.
- `scripts/cloud-supabase.sh` rewrote the git-ignored `.env.local` as usual.
