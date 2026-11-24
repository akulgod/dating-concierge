# T01: account_interests migration, pgTAP and types

Feature: my-interests
Status: done
Model: sonnet
Depends on: none
Covers: AT2, AT3, AT4, AT5, AT10, AT13, AT14, AT15, AT16, AT21, AT22, AT23, AT24 (DB parts)

## Goal
The hosted-ready schema for My interests exists: table `account_interests`, its shape check, the write function `set_account_interests`, deny-all access, pgTAP proof, and regenerated types.

## Context to read first
- `CLAUDE.md` (Conventions, Database commands, Cloud sessions → Database)
- `.claude/features/my-interests/spec.md` R9–R11, R13, R14, R18–R21
- `supabase/migrations/20261122113303_accounts_password_attempts.sql` (style: `security invoker`, `set search_path = ''`, revoke/grant lines)
- `supabase/tests/password_attempts.test.sql` (role switching with `set local role anon` / `reset role`, `throws_ok` with `'42501'`)
- `supabase/tests/accounts.test.sql` (fixture `auth.users` insert, the separation checks you must narrow, the retention block)

## Design (copied from plan.md)
Migration created with `npx supabase migration new my_interests`:
```sql
-- my-interests R18–R21: one row per account, the selected interest ids only (no email, name, text,
-- timestamps or session reference). The server checks ids against the current list (core/interests.ts);
-- the database pins only the shape, so retiring an option later (R14) needs no data rewrite.
create function public.interest_ids_ok(a text[]) returns boolean
  language sql immutable security invoker set search_path = ''
  as $$ select coalesce(
    pg_catalog.array_ndims(a) = 1
    and pg_catalog.cardinality(a) between 1 and 6
    and (select pg_catalog.bool_and(x is not null and x ~ '^[a-z][a-z0-9_]{0,31}$')
                and count(distinct x) = count(*)
           from pg_catalog.unnest(a) as x),
    false) $$;

create table public.account_interests (
  user_id uuid not null primary key references auth.users(id) on delete cascade,
  interests text[] not null check (public.interest_ids_ok(interests))
);
alter table public.account_interests enable row level security;
revoke all on public.account_interests from anon, authenticated;

-- One statement per save: empty or null array → delete the row (R10); otherwise upsert (R9, R13 last wins).
create function public.set_account_interests(p_user uuid, p_interests text[]) returns void
  language plpgsql volatile security invoker set search_path = '' as $$
begin
  if p_user is null then
    raise exception 'invalid user' using errcode = '22023';
  end if;
  if p_interests is null or pg_catalog.cardinality(p_interests) = 0 then
    delete from public.account_interests where user_id = p_user;
  else
    insert into public.account_interests (user_id, interests) values (p_user, p_interests)
      on conflict (user_id) do update set interests = excluded.interests;
  end if;
end $$;

revoke execute on function public.interest_ids_ok(text[]) from public, anon, authenticated;
revoke execute on function public.set_account_interests(uuid, text[]) from public, anon, authenticated;
grant execute on function public.interest_ids_ok(text[]) to service_role;
grant execute on function public.set_account_interests(uuid, text[]) to service_role;
```
Changes to `supabase/tests/accounts.test.sql`. Narrow two checks, keep the plan count at 37, and don't drop either:
- `no public FK to auth.users`: add `and c.conrelid <> 'public.account_interests'::regclass` to the `where`, rename the description to `'only account_interests references auth.users'`, still expecting 0.
- `no account columns in public`: add `and not (table_name = 'account_interests' and column_name = 'user_id')`, still expecting 0.

The other `accounts.test.sql` checks (RLS on every public table, no policies, anon/authenticated reach no table or function) must keep passing unchanged. They prove the new objects are locked down too.

If `immutable` with the subquery is refused, or a check constraint calling the function is refused, set `Status: blocked` with the exact error. Don't change the rule.

## Files
- Create: `supabase/migrations/<timestamp>_my_interests.sql`, `supabase/tests/account_interests.test.sql`
- Modify: `supabase/tests/accounts.test.sql`, `src/lib/database.types.ts` (regenerated)

## Steps
1. In a cloud VM: `scripts/cloud-supabase.sh --db-only`. Locally: `npx supabase start`.
2. Write `supabase/tests/account_interests.test.sql` (cases below) and the `accounts.test.sql` edits. Run `npm run db:test` and watch the new file fail.
3. `npx supabase migration new my_interests`, then paste the design SQL. Run `npx supabase migration up`.
4. `npm run db:test` until everything is green.
5. `npm run db:types` and commit the regenerated `src/lib/database.types.ts`.
6. `npm run check` and `npm test`.

## Tests
File `supabase/tests/account_interests.test.sql`, wrapped in `begin; … rollback;`, with `create extension if not exists pgtap with schema extensions;` and `select plan(N)` (count your assertions). Fixture users go straight into `auth.users`, copying the column list from `accounts.test.sql`, with ids `bbbbbbbb-0000-0000-0000-00000000000{1..5}` and emails `ti0N@example.invalid`. Every count is scoped to those ids.

Shape and access (AT21, AT24):
1. `has_table('public', 'account_interests')`.
2. Columns are exactly `{interests, user_id}`: `array(select column_name::text from information_schema.columns where table_schema='public' and table_name='account_interests' order by 1)` = `array['interests','user_id']`. Description "AT21: only user_id and interests".
3. Primary key is `user_id`: `col_is_pk('public', 'account_interests', 'user_id')`. Description "AT21: primary key user_id".
4. FK to `auth.users` with `on delete cascade`: `(select confdeltype from pg_constraint where conrelid = 'public.account_interests'::regclass and contype = 'f' and confrelid = 'auth.users'::regclass)` = `'c'`.
5. RLS on (`relrowsecurity`), and 0 rows in `pg_policies` for the table.
6. As `anon`: `select`, `insert`, `update` and `delete` on the table each throw `42501`; `select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000001', array['eat'])` throws `42501`; `select public.interest_ids_ok(array['eat'])` throws `42501`.
7. Same six as `authenticated`.
8. `has_function_privilege('service_role', 'public.set_account_interests(uuid, text[])', 'execute')` is true.

Writes (AT2–AT5, AT15, AT16):
9. "set stores the set": `set_account_interests(u1, array['eat','coffee','games'])` → `interests` for u1 = `array['eat','coffee','games']`.
10. "a second set replaces the first": then `set_account_interests(u1, array['eat','coffee','parks'])` → equals `array['eat','coffee','parks']`, and `count(*) where user_id = u1` = 1.
11. "one id" and "six ids": u2 with `array['parks']` stores 1 element. u2 with all six (`eat, drinks, coffee, games, parks, museums`) stores 6.
12. "empty array deletes the row": `set_account_interests(u1, '{}'::text[])` → 0 rows for u1. Then `set_account_interests(u1, null)` on a missing row doesn't throw (`lives_ok`) and still leaves 0 rows.
13. "consecutive sets leave one row" / "last set wins": on u3, `array['eat']` then `array['parks']` → one row, equal to `array['parks']`.
14. `set_account_interests(null, array['eat'])` throws `22023`.

Shape rejections (AT13), each `throws_ok(…, '23514')` via `set_account_interests(u4, …)`, then u4 still holds `array['eat']` (set it first):
15. 7 values (`array['eat','drinks','coffee','games','parks','museums','eat']`), and a separate 7 distinct shape-valid values (`…,'extra'`).
16. a duplicate (`array['eat','eat']`).
17. a null element (`array['eat', null]`).
18. an uppercase or odd value (`array['Eat']`, `array['food-drink']`, the hyphen fails the pattern) and a 33-character id (`array[repeat('a', 33)]`).
19. a 2-D array (`array[['eat'],['coffee']]`).
20. After all of 15–19, u4 = `array['eat']` ("rejected saves change nothing").

Retired values (AT14):
21. "a retired-looking id is storable by shape": `set_account_interests(u5, array['eat','nightclubs'])` lives. The server, not SQL, filters to the current list.

Account deletion (AT10, AT22):
22. "row goes with the auth user": u2 has a row; `delete from auth.users where id = u2` → 0 rows for u2.
23. "write for a deleted user fails": `set_account_interests(u2, array['eat'])` (u2 now deleted) throws `23503`, and 0 rows for u2.

Retention (AT23):
24. "cleanup functions keep interests": set `last_sign_in_at = now() - interval '400 days'` on u3, run `select public.erase_expired_pick_texts(); select public.erase_old_area_bounds(); select public.purge_old_llm_calls(); select public.purge_old_password_attempts();` → u3's row is still there.

`supabase/tests/accounts.test.sql`: the two narrowed checks pass, and the whole file still passes with `plan(37)`.

## Done when
- [ ] `npm run db:test` passes (all files)
- [ ] `npm run db:types` leaves no diff after commit
- [ ] `npm run check` and `npm test` pass
- [ ] One commit on `feat/my-interests`: `T01: account_interests migration, pgTAP and types`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any TypeScript besides the regenerated types (db functions are T05).
- `scripts/db-cleanup.mjs` (must not change; the T03 scan pins it).
- `npx supabase db push` to hosted (the user does it at deploy).
- `npx supabase db reset` (never without asking).

## Notes / blocked reason
- `npx supabase migration new` hangs when stdin is not a TTY; the migration file was created by hand with the same timestamp name pattern.
- The new pgTAP file plans 44 assertions (task text left the count to the implementer).
