# T03: Password-attempt limit table and cleanup

Feature: accounts
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02 (both regenerate `src/lib/database.types.ts`)
Parallel group: C (with T05, T06, T07)
Covers: AT40 (cleanup part), AT41 (table part), AT43 (table part), AT44 (DB part)

## Goal
After this task, `public.password_attempts` and three functions implement the fallback limit: at most 10 failed password sign-ins per email per 15 minutes, keyed by an HMAC, with no IP and no email. The daily cleanup purges old rows.

## Context to read first
- `CLAUDE.md`: *Conventions*, *Commands → Database*; principle 1
- `.claude/features/accounts/spec.md`: R39, A11, AT44
- `.claude/features/accounts/plan.md`: *Data model → Migration 2*, P7, *User answers* 4 (purge on every attempt plus daily; spec R39/A11: a row may remain up to about a day)
- `supabase/migrations/20261115072653_llm_calls.sql`, `supabase/tests/llm_calls.test.sql` (style)
- `scripts/db-cleanup.mjs`

## Design (copied from plan.md)
Migration `accounts_password_attempts`:
```sql
create table public.password_attempts (
  id bigint generated always as identity primary key,
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),  -- HMAC-SHA256 hex of the normalised email
  attempted_at timestamptz not null default now()
);
create index password_attempts_key_time_idx on public.password_attempts (key_hash, attempted_at);
create index password_attempts_time_idx on public.password_attempts (attempted_at);
alter table public.password_attempts enable row level security;
revoke all on public.password_attempts from anon, authenticated;

create function public.begin_password_attempt(p_key text) returns bigint
  language plpgsql volatile security invoker set search_path = '' as $$
declare v_id bigint;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid key' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_key, 0));
  delete from public.password_attempts where attempted_at <= pg_catalog.now() - interval '15 minutes';
  if (select count(*) from public.password_attempts where key_hash = p_key) >= 10 then
    return null;
  end if;
  insert into public.password_attempts (key_hash) values (p_key) returning id into v_id;
  return v_id;
end $$;
create function public.forget_password_attempt(p_id bigint) returns void
  language sql volatile security invoker set search_path = ''
  as $$ delete from public.password_attempts where id = p_id $$;
create function public.purge_old_password_attempts() returns integer
  language sql volatile security invoker set search_path = ''
  as $$ with d as (delete from public.password_attempts
        where attempted_at <= pg_catalog.now() - interval '15 minutes' returning 1)
        select count(*)::integer from d $$;
-- each of the three: revoke execute … from public, anon, authenticated; grant execute … to service_role;
```
Header comment: accounts spec R39, A11; plan P7. "No IP, no email: key_hash is an HMAC keyed by a server secret."

`scripts/db-cleanup.mjs`: add one more always-run step after the llm-call-log purge, in the same style:
`db.rpc("purge_old_password_attempts")` → `Deleted N password-attempt row(s) older than 15 minutes.`, or on error `Password-attempt purge failed: <message>` and `failed = true`. Update the header comment. It never touches `auth` (AT40).

## Files
- Create: `supabase/migrations/<timestamp>_accounts_password_attempts.sql`, `supabase/tests/password_attempts.test.sql`, `src/lib/db/cleanup-script.test.ts`
- Modify: `scripts/db-cleanup.mjs`, `src/lib/database.types.ts` (regenerated)

## Steps
1. Write the tests; watch them fail.
2. Migration; `npx supabase migration up`; `npm run db:test`.
3. Cleanup script; `npm run db:types`; `npm run check`; `npm test`.

## Tests
File `supabase/tests/password_attempts.test.sql` (`begin; … rollback;`). Keys: `k1 = repeat('a', 64)`, `k2 = repeat('b', 64)` (this file's own fixtures). Start by deleting rows with these keys only.

Access (AT41):
- "RLS on, no policies": `relrowsecurity` true; 0 rows in `pg_policies` for the table.
- "anon cannot select/insert/update/delete" and the same for `authenticated` (`throws_ok … '42501'`).
- "anon/authenticated cannot execute the three functions" (`throws_ok … '42501'` for each, as each role).

Schema (AT43):
- `columns_are('public', 'password_attempts', array['id','key_hash','attempted_at'], 'no email, IP or user id')`.
- `has_index` for both indexes.
- "key must be 64 hex": an insert with `key_hash 'abc'` → `23514`; `begin_password_attempt('ABC')` → `22023`; `begin_password_attempt(null)` → `22023`.

Window (AT44):
- "first ten are allowed": ten calls `begin_password_attempt(k1)` each return non-null.
- "the 11th is refused": the 11th returns null, and the row count for `k1` stays 10.
- "other emails unaffected": `begin_password_attempt(k2)` is non-null.
- "works again 15 minutes after the first failure": `update public.password_attempts set attempted_at = now() - interval '15 minutes' where key_hash = k1 and id = (select min(id) … k1)` → `begin_password_attempt(k1)` is non-null, and the purge removed that row (count of `k1` rows older than 15 min = 0).
- "14 minutes is still inside the window": reset `k1` to 10 rows all at `now() - interval '14 minutes'` → the next call returns null.
- "a success doesn't count": for a fresh key `k3 = repeat('c', 64)`: `id := begin_password_attempt(k3)`; `forget_password_attempt(id)` → count for `k3` = 0.
- "purge removes only old rows": rows at `now() - 16 min` and `now() - 1 min` → `purge_old_password_attempts()` returns ≥ 1; the 1-minute row remains.

File `src/lib/db/cleanup-script.test.ts` (reads `scripts/db-cleanup.mjs` text):
- "purges password attempts": contains `purge_old_password_attempts`.
- "AT40: never deletes accounts": contains none of `auth.admin`, `deleteUser`, `auth.users`, `schema("auth")`, `.schema('auth')`.

## Done when
- [ ] `npm run db:test` passes
- [ ] `npm run db:types` committed; `npm run check`, `npm test` pass
- [ ] One commit on the feature branch: `T03: Password-attempt limit table and cleanup`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The HMAC key and the rpc wrappers (T08), the flow that calls them (T06).

## Notes / blocked reason
