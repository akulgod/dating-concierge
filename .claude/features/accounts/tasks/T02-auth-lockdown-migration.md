# T02: Auth lockdown migration, config and pgTAP

Feature: accounts
Status: done
Model: sonnet
Depends on: T01 (done: variant H1; its corrections are applied below)
Parallel group: B (with T04)
Covers: AT2 (DB part), AT27 (config part), AT7 (DB + config part), AT16 (DB part), AT17 (DB part), AT24 (config part), AT38 (cascade part), AT39, AT40 (DB part), AT41, AT43

## Goal
After this task, a migration closes public sign-up through a `before_user_created` hook, strips Google's photo from both auth tables on every write, and keeps Google's tokens out of `auth.flow_state`. The local config enables the hook and the Google provider and sets a 12-char minimum password. pgTAP proves all of it, plus the schema-wide "no account data in `public`" and RLS rules.

## Context to read first
- `CLAUDE.md`: *Conventions* (migrations, RLS, pgTAP scoped to own fixture ids), *Commands → Database*, *Cloud sessions → Database*
- `.claude/features/accounts/tasks/T01-verify-supabase-auth-facts.md` *Notes*: the hook variant and SQL condition, and the exact column names of `auth.users`, `auth.identities` and `auth.flow_state` (NOT NULL columns needed for fixtures)
- `supabase/migrations/20261115072653_llm_calls.sql` (function style: `set search_path = ''`, revoke/grant)
- `supabase/tests/llm_calls.test.sql`, `supabase/tests/rls.test.sql` (pgTAP style)
- `supabase/config.toml` (the `[auth]` sections)

## Design (copied from plan.md)
Migration `accounts_auth_lockdown` (`npx supabase migration new accounts_auth_lockdown`):
```sql
create function public.hook_before_user_created(event jsonb) returns jsonb
  language sql stable security invoker set search_path = ''
  as $$ select case
    when coalesce((event->'user'->>'is_anonymous')::boolean, false)
      then '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb
    when event->'user'->'app_metadata'->>'provider' = 'google'
      then '{}'::jsonb
    else '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb
  end $$;
-- Variant H1 (T01): exactly this body, no other allow branch. Admin create (dashboard Add user) never calls the hook; Invite does and is refused.
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;

create function public.strip_user_photo() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.raw_user_meta_data is not null then
    new.raw_user_meta_data := new.raw_user_meta_data - 'avatar_url' - 'picture';
  end if;
  return new;
end $$;
create trigger strip_user_photo before insert or update on auth.users
  for each row execute function public.strip_user_photo();
-- strip_identity_photo(): the same on new.identity_data; trigger strip_identity_photo on auth.identities.
-- drop_flow_provider_tokens(): new.provider_access_token := null; new.provider_refresh_token := null;
--   trigger drop_flow_provider_tokens before insert or update on auth.flow_state.
revoke execute on function public.strip_user_photo(), public.strip_identity_photo(),
  public.drop_flow_provider_tokens() from public, anon, authenticated;
```
Start the migration with a header comment: accounts spec R6, R13, R14; plan P4–P6.

`supabase/config.toml` changes (keep everything else):
- `[auth]`: `additional_redirect_urls = ["https://127.0.0.1:3000", "http://localhost:3000/account/google/callback", "http://127.0.0.1:3000/account/google/callback"]`; `minimum_password_length = 12`. Keep `enable_signup = true`, `enable_anonymous_sign_ins = false`, `enable_manual_linking = false`.
- A new section:
  ```toml
  [auth.hook.before_user_created]
  enabled = true
  uri = "pg-functions://postgres/public/hook_before_user_created"
  ```
- A new section (or `enabled = false` if T01's F5 says GoTrue won't start with unset env):
  ```toml
  [auth.external.google]
  enabled = true
  client_id = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)"
  secret = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET)"
  skip_nonce_check = false
  ```
- `[auth.email]`: keep `enable_confirmations = false`. There's no `[auth.email.smtp]` section; don't add one. `[auth.sms] enabled = false` stays.

## Files
- Create: `supabase/migrations/<timestamp>_accounts_auth_lockdown.sql`, `supabase/tests/accounts.test.sql`, `src/app/auth-config.test.ts`
- Modify: `supabase/config.toml`, `src/lib/database.types.ts` (regenerated)

## Steps
1. Write `accounts.test.sql` and `auth-config.test.ts`; run them and watch them fail.
2. Write the migration; `npx supabase migration up`; `npm run db:test`.
3. Edit `config.toml`. Restart the local stack and confirm auth starts (`npx supabase status`).
4. `npm run db:types`, then `npm run check`, `npm test`.
5. If the schema-wide grant test (below) finds an existing `public` function or table executable/readable by `anon` or `authenticated`, add the matching `revoke` to this migration (mechanical) and note it under *Notes*.

## Tests
File `supabase/tests/accounts.test.sql` (`begin; … rollback;`; fixture user ids `aaaaaaaa-0000-0000-0000-0000000000NN`; emails `tNN@example.invalid`). Build each `auth.users` fixture with the NOT NULL columns from T01's notes (`id`, `is_anonymous false`, `is_sso_user false`, plus `instance_id '00000000-0000-0000-0000-000000000000'`, `aud 'authenticated'`, `role 'authenticated'`, `email`, `raw_app_meta_data`, `raw_user_meta_data`, `created_at`, `updated_at`). `auth.identities` needs `id`, `provider_id`, `user_id`, `identity_data` (NOT NULL), `provider`. `auth.flow_state` needs `id`, `provider_type`, `authentication_method`, `email_optional`.

Hook (AT7):
- "hook rejects email sign-up": `hook_before_user_created('{"user":{"app_metadata":{"provider":"email","providers":["email"]}}}')` = `'{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb`.
- "hook rejects phone": provider `phone` → the reject object.
- "hook rejects anonymous": `{"user":{"is_anonymous":true,"app_metadata":{"provider":"google"}}}` → the reject object.
- "hook rejects another provider": `github`, and `sso:abc` → the reject object.
- "hook rejects a payload without app_metadata": `'{"user":{}}'` and `'{}'` → the reject object.
- "hook allows Google": `{"user":{"app_metadata":{"provider":"google","providers":["google"]}}}` → `'{}'::jsonb`.
- "a marker can't open sign-up": `{"user":{"app_metadata":{"provider":"email","created_by":"owner"},"user_metadata":{"created_by":"owner"}}}` → the reject object (H1 has no marker branch).
- "T01's real sign-up payload is rejected": the payload shape from T01 F1 (`{"user":{"aud":"authenticated","email":"t@example.invalid","identities":[],"app_metadata":{"provider":"email","providers":["email"]},"is_anonymous":false,"user_metadata":{}},"metadata":{"name":"before-user-created"}}`) → the reject object.
- "anon/authenticated cannot execute the hook": `has_function_privilege('anon', 'public.hook_before_user_created(jsonb)', 'execute')` is false; same for `authenticated`; true for `supabase_auth_admin` (`has_function_privilege` works without switching role). The trigger functions need no grant to `supabase_auth_admin` (EXECUTE is checked only at `create trigger`, T01 F7).

Photo stripping (AT16):
- "insert strips avatar_url and picture": insert a user with `raw_user_meta_data = '{"name":"N","full_name":"N F","avatar_url":"https://x/a","picture":"https://x/p","email":"t01@example.invalid"}'` → the stored row has neither key and keeps `name`, `full_name`, `email`.
- "update strips again": `update auth.users set raw_user_meta_data = raw_user_meta_data || '{"picture":"https://x/p2"}'` → no `picture`.
- "null metadata stays null": insert with `raw_user_meta_data` null → still null.
- "triggers are enabled for normal operation" (T01 F7: `supabase test db` runs as `postgres`, which can't `set role supabase_auth_admin`; firing under GoTrue's role was proven in T01): for each of `strip_user_photo` on `auth.users`, `strip_identity_photo` on `auth.identities` and `drop_flow_provider_tokens` on `auth.flow_state`, `select tgenabled from pg_trigger where tgrelid = '<table>'::regclass and tgname = '<name>' and not tgisinternal` = `'O'`, and `tgtype & 2 = 2` (BEFORE), `tgtype & 1 = 1` (ROW), `tgtype & 4 = 4` (INSERT), `tgtype & 16 = 16` (UPDATE). All writes in this file run as `postgres`.
- "identity insert and update strip": insert an `auth.identities` row for the fixture user (`provider 'google'`, `provider_id 'g-1'`, `identity_data '{"sub":"g-1","picture":"https://x/p","avatar_url":"https://x/a","name":"N"}'`) → neither key; an update adding `picture` → stripped.

Flow state (AT17):
- "flow_state never keeps Google tokens": insert an `auth.flow_state` row (NOT NULL columns per T01) with `provider_access_token 'ya29.x'`, `provider_refresh_token '1//x'` → both null; an update setting them → both null.

Separation and schema (AT2, AT43, AT41, AT39):
- "no public FK to auth.users": `select count(*) from pg_constraint c join pg_class t on t.oid = c.conrelid join pg_namespace n on n.oid = t.relnamespace where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and n.nspname = 'public'` = 0. Run this **before** the cascade fixture below.
- "no account columns in public": `select count(*) from information_schema.columns where table_schema = 'public' and column_name in ('email','name','full_name','avatar_url','picture','phone','user_id','auth_user_id')` = 0.
- "every public table has RLS": `select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity` = 0.
- "no policies in public": `select count(*) from pg_policies where schemaname = 'public'` = 0.
- "browser roles reach no public table": for `anon` and `authenticated`, `select count(*) from pg_class c join pg_namespace n … where nspname='public' and relkind='r' and (has_table_privilege(<role>, c.oid, 'select') or has_table_privilege(<role>, c.oid, 'insert') or has_table_privilege(<role>, c.oid, 'update') or has_table_privilege(<role>, c.oid, 'delete'))` = 0.
- "browser roles execute no public function": for `anon` and `authenticated`, `select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and has_function_privilege(<role>, p.oid, 'execute')` = 0.
- "deleting an auth user leaves session data" (AT39): insert a session, a participant and a swipe with this file's fixture ids (copy the minimal inserts from `async_swipe.test.sql`), plus an auth user; `delete from auth.users where id = <it>` → the session, participant and swipe counts for those ids are unchanged.

Cascade rule (AT38):
- "an account-owned row goes with the user": `create table public.t02_owned (user_id uuid not null references auth.users(id) on delete cascade); alter table public.t02_owned enable row level security;` insert a user and a row, delete the user → `t02_owned` count 0. (Created after the FK/RLS assertions; rolled back.)

Retention (AT40):
- "cleanup keeps idle accounts": a user with `last_sign_in_at = now() - interval '400 days'` and `created_at = now() - interval '401 days'`; `select public.erase_expired_pick_texts(); select public.erase_old_area_bounds(); select public.purge_old_llm_calls();` → the user still exists.

File `src/app/auth-config.test.ts` (reads `supabase/config.toml` as text; a small section parser: split on `^\[` headers, then parse `key = value` lines):
- "AT7: sign-up closed by the hook": `[auth.hook.before_user_created]` has `enabled = true` and `uri = "pg-functions://postgres/public/hook_before_user_created"`.
- "AT7: no other way in": `[auth]` `enable_anonymous_sign_ins = false`, `enable_manual_linking = false`; `[auth.sms]` `enabled = false`; every `[auth.external.*]` section except `google` has `enabled = false` (or is absent); `[auth.web3.solana]` `enabled = false`.
- "AT24: no email sending": there's no `[auth.email.smtp]` section with `enabled = true`; `[auth.email]` `enable_confirmations = false`.
- "A12: minimum password length": `[auth]` `minimum_password_length = 12`.
- "R40/R9: callback allowed": `additional_redirect_urls` includes `http://localhost:3000/account/google/callback`.
- "AT27: no session time-box or inactivity timeout": `[auth.sessions]` is absent, or its `timebox` and `inactivity_timeout` are absent, `"0"` or empty.
- "R14: Google secret from env": `[auth.external.google]` `secret` starts with `"env(`.

## Done when
- [ ] `npm run db:test` passes (`accounts.test.sql` plus every existing file)
- [ ] `npm run db:types` run and committed; `npm run check` and `npm test` pass
- [ ] Local auth restarts with the new config (`npx supabase status` lists the auth URL); note any warning in *Notes*
- [ ] One commit on the feature branch: `T02: Auth lockdown migration, config and pgTAP`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `password_attempts` (T03), the `auth:check` script (T13), any app code, any hosted `db push` (owner, at deploy).

## Notes / blocked reason
Done 2026-11-22. Migration `20261122113054_accounts_auth_lockdown.sql`, config changes as designed (Google provider enabled with `env(...)` values; the stack restarts healthy, `/settings` shows `google: true`, and a live `POST /signup` returns 403 "Sign-ups are closed.").
- `accounts.test.sql` has 37 assertions (plan count adjusted from my estimate). pgTAP runs as `postgres`, so photo/token triggers are asserted by writes plus `tgenabled`/`tgtype` checks (T01 F7).
- The schema-wide grant tests found nothing to revoke; no extra revokes added.
- `src/lib/database.types.ts` regenerated: one added line (the hook function type).
- Not run: the "fails without the change" check on the config test beyond its first run (4 of 7 failed before the config edit); the pgTAP file fails before the migration since the hook function doesn't exist.
