# T01: Verify Supabase Auth facts locally

Feature: accounts
Status: todo <!-- todo → in-progress → done | blocked -->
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
- [ ] Every F1–F9 row filled; the variant chosen with its exact SQL condition
- [ ] Temporary DB objects dropped; `git status` shows only this file changed
- [ ] One commit on the feature branch: `T01: Verify Supabase Auth facts locally`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Writing the real migration (T02), any app code, any hosted call.

## Notes / blocked reason
