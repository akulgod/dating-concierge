# T01: Schema: link rows, links, taps and holder functions

Feature: shared-link-profiles
Status: done
Model: sonnet
Depends on: none
Covers: AT1, AT2, AT3, AT5, AT6, AT7, AT24, AT26, AT27, AT28 (database side)

## Goal
`account_profiles` can hold waiting asks and link-filled friends (`source = 'link'`); new tables `profile_links` and `profile_link_taps` exist, locked down; the holder's SQL functions (list, ask, new link, stop link, rename) exist, and `update_account_profile` refuses link rows. Types regenerated.

## Context to read first
- `CLAUDE.md` (Conventions: migrations, RLS + pgTAP, `harden_default_privileges`; gotchas: `migration new` waits on stdin, Postgres regex repetition cap, "Tables tied to an account")
- `supabase/migrations/20261128100000_group_profiles.sql` (the table, `create_account_profile`, `update_account_profile`, advisory lock, grants) and `20261128120000_profile_name_visible.sql`
- `supabase/migrations/20261124074952_my_interests.sql` (`interest_ids_ok`: `interest_ids_ok(null)` is false)
- `supabase/migrations/20261127164157_my_plans_handoffs.sql` (hash check, taps table pattern)
- `supabase/tests/group_profiles.test.sql` (pgTAP style, fixture users in `auth.users`)

## Design (copied from plan.md)
File `supabase/migrations/20261203100000_profile_links.sql` (write it directly; must sort after every existing migration).

```sql
alter table public.account_profiles
  add column source text not null default 'holder' check (source in ('holder', 'link'));
-- verify the inline check's name first:
-- select conname from pg_constraint where conrelid = 'public.account_profiles'::regclass and contype = 'c';
alter table public.account_profiles drop constraint account_profiles_interests_check;
alter table public.account_profiles alter column interests drop not null;
alter table public.account_profiles add constraint account_profiles_interests_check
  check ((interests is null and source = 'link') or public.interest_ids_ok(interests));
alter table public.account_profiles add constraint account_profiles_link_is_friend
  check (source = 'holder' or kind = 'friend');

create table public.profile_links (
  profile_id uuid primary key references public.account_profiles(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index profile_links_expires_idx on public.profile_links (expires_at);

create table public.profile_link_taps (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.account_profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index profile_link_taps_profile_idx on public.profile_link_taps (profile_id, created_at);
create index profile_link_taps_created_idx on public.profile_link_taps (created_at);

alter table public.profile_links enable row level security;
alter table public.profile_link_taps enable row level security;
revoke all on public.profile_links from anon, authenticated;
revoke all on public.profile_link_taps from anon, authenticated;
```
Add a one-line SQL comment above each object saying what it is (plain words, no spec ids).

Functions: `security invoker set search_path = ''`, `pg_catalog.`-qualified built-ins, `revoke execute … from public, anon, authenticated`, `grant execute … to service_role`. Each raises `invalid user` with errcode `22023` when `p_user` is null; functions taking a hash raise `22023` when it is null or `!~ '^[0-9a-f]{64}$'`. "Lock the account" = `perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_profiles:' || p_user::text, 0));` (same key as `create_account_profile`).

```
list_account_profiles(p_user uuid)
  returns table (id uuid, kind text, name text, interests text[], source text, link_valid boolean)
  language sql stable:
  select p.id, p.kind, p.name, p.interests, p.source,
         exists (select 1 from public.profile_links l where l.profile_id = p.id and l.expires_at > pg_catalog.now())
    from public.account_profiles p where p.user_id = p_user;
  (sql function: a null p_user simply returns no rows)

create_profile_ask(p_user uuid, p_name text, p_name_key text, p_code_hash text) returns text   plpgsql volatile
  1. null user / bad hash → 22023
  2. lock the account
  3. if count(*) of the user's kind = 'friend' rows >= 20 → return 'limit'
  4. if count(*) of the user's rows with source = 'link' and interests is null >= 5 → return 'waiting_limit'
  5. if a 'friend' row of the user has name_key = p_name_key → return 'duplicate'
  6. insert account_profiles (user_id, kind, name, name_key, interests, source)
       values (p_user, 'friend', p_name, p_name_key, null, 'link') returning id into v_id;
     insert profile_links (profile_id, code_hash, expires_at) values (v_id, p_code_hash, pg_catalog.now() + interval '30 days');
     return 'created'

renew_profile_link(p_user uuid, p_id uuid, p_code_hash text) returns text   plpgsql volatile
  1. null user / bad hash → 22023
  2. perform 1 from account_profiles where id = p_id and user_id = p_user and source = 'link' for update;
     if not found → return 'not_found'
  3. delete from profile_link_taps where profile_id = p_id;
  4. insert into profile_links (profile_id, code_hash, expires_at) values (p_id, p_code_hash, now() + interval '30 days')
       on conflict (profile_id) do update set code_hash = excluded.code_hash,
         expires_at = excluded.expires_at, created_at = pg_catalog.now();
     return 'renewed'

stop_profile_link(p_user uuid, p_id uuid) returns text   plpgsql volatile
  1. null user → 22023
  2. same ownership lookup `for update`; not found → 'not_found'
  3. delete from profile_links where profile_id = p_id; return 'stopped'   (also when there was no link)

rename_account_profile(p_user uuid, p_id uuid, p_name text, p_name_key text) returns text   plpgsql volatile
  1. null user → 22023
  2. lock the account
  3. perform 1 … where id = p_id and user_id = p_user and source = 'link' and interests is not null for update;
     not found → 'not_found'
  4. another 'friend' row of the user (id <> p_id) with name_key = p_name_key → 'duplicate'
  5. update set name = p_name, name_key = p_name_key, updated_at = now() where id = p_id and user_id = p_user;
     return 'renamed'

update_account_profile: `create or replace` with the same signature and body as today, except the
  ownership select is `where id = p_id and user_id = p_user and source = 'holder' for update`
  (a link row answers 'not_found'; its interests can't be changed by the holder).
```

## Files
- Create: `supabase/migrations/20261203100000_profile_links.sql`, `supabase/tests/profile_links.test.sql`
- Modify: `supabase/tests/group_profiles.test.sql` (the "exact columns" assertion gains `source`), `src/lib/database.types.ts` (regenerated)

## Steps
1. `scripts/cloud-supabase.sh --db-only` in a cloud VM (or `npx supabase start` locally).
2. Write `supabase/tests/profile_links.test.sql` first (below); `npx supabase migration up` won't have the objects yet, so `npm run db:test` fails.
3. Write the migration; `npx supabase migration up`; `npm run db:test` until green (including the updated `group_profiles.test.sql`).
4. `npm run db:types`; `npm run check`; `npm test`.

## Tests
`supabase/tests/profile_links.test.sql` (runs as postgres; `begin; … select * from finish(); rollback;`). Fixture users `12121212-0000-0000-0000-00000000000N`, N = 1…4, inserted like `group_profiles.test.sql`. Hashes: `encode(sha256(convert_to('code-a','UTF8')),'hex')` etc. Scope every count to fixture user ids.

Structure and privileges (AT28):
- `has_table` for both tables; exact columns: `profile_links` = `code_hash, created_at, expires_at, profile_id`; `profile_link_taps` = `created_at, id, profile_id`.
- Both FKs to `account_profiles` have `confdeltype = 'c'`; RLS on, 0 policies on both.
- As `anon` and as `authenticated`: `select`/`insert`/`delete` on both tables throw `42501`; executing each of `list_account_profiles`, `create_profile_ask`, `renew_profile_link`, `stop_profile_link`, `rename_account_profile` throws `42501`.
- `has_function_privilege('service_role', …, 'execute')` is true for each.

Create ask (AT1, AT24):
- `create_profile_ask(U1, 'Sam', 'sam', hashA)` = `'created'`; the row has `kind = 'friend'`, `source = 'link'`, `interests is null`; `profile_links` has exactly one row for it with `code_hash = hashA` and `expires_at = now() + interval '30 days'`; no column anywhere stores the raw text `code-a`.
- Bad hash (`'xyz'`) and null user throw `22023`.

Names (AT2):
- `create_profile_ask(U1, 'SAM', 'sam', hashB)` = `'duplicate'`; still one 'friend' row with key `sam`.
- `create_account_profile(U1, 'friend', 'sam', 'sam', array['eat'])` = `'duplicate'` (a waiting ask blocks a hand-made friend of the same name).
- After `create_account_profile(U1,'friend','Alex','alex',array['eat'])`, `create_profile_ask(U1,'alex','alex',hashC)` = `'duplicate'`.
- `create_profile_ask` with `'sam@x.io'`, `'Sam 0712345'`, `repeat('a',31)` throws `23514`; `'Zoë'` (key `'zoë'`) = `'created'`.

Limits (AT3):
- U2 with 5 asks (5 distinct names and hashes) → the 6th = `'waiting_limit'`; U2 still has 5 rows.
- U3 with 19 holder friends (`create_account_profile` in a `generate_series`) + 1 ask → another ask = `'limit'` and `create_account_profile(U3,'friend',…)` = `'limit'`; U3 has 20 friend rows.

Constraints:
- `create_account_profile(U4,'friend','N','n',null)` throws `23514` (holder rows need interests).
- A direct insert of `source = 'link'`, `kind = 'group'` throws `23514`.

List (AT8 data shape, R9):
- `list_account_profiles(U1)` returns only U1's rows (count = U1's rows) with columns exactly `id, kind, name, interests, source, link_valid`; Sam's `link_valid` is true; after `update profile_links set expires_at = now() - interval '1 minute'` for Sam it is false (restore it after).

New link / Stop link (AT6, AT24, AT27):
- Insert two taps for Sam directly. `renew_profile_link(U1, samId, hashD)` = `'renewed'`; no `profile_links` row has `hashA`; Sam's link has `hashD`; Sam has 0 taps.
- `renew_profile_link(U2, samId, hashE)` = `'not_found'` and Sam's hash is still `hashD`; a random uuid = `'not_found'`; Alex (holder row) id = `'not_found'`.
- `stop_profile_link(U2, samId)` = `'not_found'`, link still there. `stop_profile_link(U1, samId)` = `'stopped'`; Sam has no link row; Sam's profile row remains. Calling it again = `'stopped'`.

Rename and holder edits (AT5, AT27):
- `rename_account_profile(U1, samId, 'Sammy', 'sammy')` on the waiting row = `'not_found'`.
- `update account_profiles set interests = array['eat','games'] where id = samId` (stands in for the friend's save). Then rename → `'renamed'`; name `Sammy`, interests still `{eat,games}`.
- Rename to `'Alex'`/`'alex'` = `'duplicate'`; rename by U2 = `'not_found'`; name unchanged.
- `update_account_profile(U1, samId, 'Sammy', 'sammy', array['parks'])` = `'not_found'`; interests still `{eat,games}`.
- `update_account_profile` on Alex (holder row) still = `'updated'`.

Delete and account deletion (AT7, AT26):
- Give Sam a link (`renew`) and a tap; `delete from account_profiles where id = samId` → 0 `profile_links` and 0 taps for samId.
- Give U2 an ask; `delete from auth.users where id = U1` → 0 rows for U1 in `account_profiles`; 0 `profile_links`/taps whose profile was U1's (count by the ids captured before); U2's 5 rows and links untouched.

Existing test: `supabase/tests/group_profiles.test.sql` exact-columns array becomes `['created_at','id','interests','kind','name','name_key','source','updated_at','user_id']`; everything else there stays green unchanged.

## Done when
- [ ] `npm run check` passes
- [ ] `npm run db:test` passes (all files); `npm test` passes
- [ ] `npm run db:types` committed with no diff afterwards
- [ ] One commit on `feat/shared-link-profiles`: `T01: Schema: link rows, links, taps and holder functions`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Friend functions (`check_`/`save_`/`remove_profile_link`) and the purge (T02). Any TypeScript besides the generated types.

## Notes / blocked reason

No deviations. Constraint name `account_profiles_interests_check` verified. The test uses `no_plan()`. `renew_profile_link` and `stop_profile_link` do not take the account advisory lock (per design). Types regenerated; typecheck passes.
