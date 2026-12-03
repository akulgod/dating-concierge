# T02: Schema: friend functions, purge and cleanup

Feature: shared-link-profiles
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01
Covers: AT6, AT7, AT11, AT12, AT14, AT15, AT16, AT17, AT18, AT24, AT25, AT26, AT28 (database side)

## Goal
The friend link's three database operations (check, save, remove) work by code hash alone, with the 30-day expiry and the 10-per-hour limit; the daily cleanup purges expired links and hour-old taps.

## Context to read first
- `CLAUDE.md` (Commands: `db:cleanup`; Conventions)
- `.claude/features/shared-link-profiles/tasks/T01-schema-holder.md` (the tables and holder functions this builds on)
- `supabase/migrations/20261203100000_profile_links.sql` (T01)
- `supabase/migrations/20261127164157_my_plans_handoffs.sql` (`begin_plan_save` rate-limit pattern, `purge_plan_handoffs`)
- `scripts/db-cleanup.mjs`, `src/lib/db/cleanup-script.test.ts`

## Design (copied from plan.md)
File `supabase/migrations/20261203110000_profile_links_friend.sql`. Friend functions take only a code hash. All `security invoker set search_path = ''`, revoked from `public, anon, authenticated`, granted to `service_role`. A live link is `code_hash = p_code_hash and expires_at > pg_catalog.now()`. Qualify every column with a table alias (`l.`, `t.`, `p.`): output column names otherwise clash in PL/pgSQL. These functions never raise for an unknown or malformed hash; they answer `'gone'`.

```
check_profile_link(p_code_hash text) returns boolean   language sql stable
  select coalesce(p_code_hash ~ '^[0-9a-f]{64}$', false)
     and exists (select 1 from public.profile_links l where l.code_hash = p_code_hash and l.expires_at > pg_catalog.now())

save_profile_link(p_code_hash text, p_interests text[]) returns table (outcome text, valid_until timestamptz)
  plpgsql volatile:
  1. hash null or !~ '^[0-9a-f]{64}$' → return query select 'gone'::text, null::timestamptz; return
  2. select l.profile_id, l.expires_at into v_profile, v_until from public.profile_links l
       where l.code_hash = p_code_hash and l.expires_at > pg_catalog.now() for update;
     not found → 'gone', null
  3. if (select pg_catalog.count(*) from public.profile_link_taps t where t.profile_id = v_profile
           and t.created_at > pg_catalog.now() - interval '1 hour') >= 10 → 'limited', null
  4. insert into public.profile_link_taps (profile_id) values (v_profile);
  5. update public.account_profiles p set interests = p_interests, updated_at = pg_catalog.now()
       where p.id = v_profile and p.source = 'link';
     (invalid interests raise 23514 from the table check, rolling back the tap too)
  6. return 'saved', v_until

remove_profile_link(p_code_hash text) returns text   plpgsql volatile
  1. hash malformed → 'gone'
  2. same live-link lookup `for update`; not found → 'gone'
  3. same hourly count >= 10 → 'limited'
  4. delete from public.account_profiles p where p.id = v_profile and p.source = 'link';   (cascades link and taps)
     return 'removed'

purge_profile_links() returns integer   language sql volatile
  with l as (delete from public.profile_links where expires_at <= pg_catalog.now() returning 1),
       t as (delete from public.profile_link_taps where created_at <= pg_catalog.now() - interval '1 hour' returning 1)
  select ((select pg_catalog.count(*) from l) + (select pg_catalog.count(*) from t))::integer
```
A waiting ask whose link expired or was stopped stays as a waiting row; the purge deletes only `profile_links` and taps.

`scripts/db-cleanup.mjs`: after the `purge_plan_handoffs` block, a new always-run block calling `db.rpc("purge_profile_links")`; on error print `Friend link purge failed: ${error.message}` and set `failed = true`; otherwise print `Deleted ${n} expired friend link and hour-old link tap row(s).` Update the file's header comment to mention expired friend links and their tap rows.

## Files
- Create: `supabase/migrations/20261203110000_profile_links_friend.sql`, `supabase/tests/profile_links_friend.test.sql`
- Modify: `scripts/db-cleanup.mjs`, `src/lib/db/cleanup-script.test.ts`, `src/lib/database.types.ts` (regenerated)

## Steps
1. Write the pgTAP file and the cleanup test case; see them fail.
2. Write the migration; `npx supabase migration up`; `npm run db:test`.
3. Edit `db-cleanup.mjs`; `npm run db:types`; `npm run check`; `npm test`.

## Tests
`supabase/tests/profile_links_friend.test.sql`. Fixture users `13131313-0000-0000-0000-00000000000N`, N = 1…3. Set up asks with `create_profile_ask` (T01). Hashes as in T01 (`encode(sha256(convert_to('code-x','UTF8')),'hex')`). Scope counts to fixture ids.

Privileges (AT28):
- As `anon` and `authenticated`: executing `check_profile_link`, `save_profile_link`, `remove_profile_link`, `purge_profile_links` throws `42501`. `service_role` has execute on each.
- `pg_get_function_result('public.save_profile_link(text, text[])'::regprocedure)` = `'TABLE(outcome text, valid_until timestamp with time zone)'` (no name column ever returned).

Check:
- `check_profile_link(hashA)` true for a fresh ask; `check_profile_link('nothex')`, `check_profile_link(null)` and a random 64-hex hash are false.

Save (AT11, AT12):
- `save_profile_link(hashA, array['eat','games'])` returns one row `('saved', <the link's expires_at>)`; the profile's interests = `{eat,games}`; 1 tap.
- Save `array['parks']` → `'saved'`; interests = `{parks}`.
- `save_profile_link(hashA, '{}'::text[])` throws `23514`; interests still `{parks}`; tap count unchanged.

Rate limit (AT14):
- New ask hashB; insert 9 taps for it directly → save = `'saved'` (the 10th); next save = `('limited', null)` and interests unchanged; `remove_profile_link(hashB)` = `'limited'` and the row still exists.
- `update profile_link_taps set created_at = now() - interval '61 minutes'` for that profile → save = `'saved'`.

Expiry (AT17):
- `update profile_links set expires_at = now() + interval '1 minute'` → check true, save `'saved'`.
- `… = now() - interval '1 minute'` → check false; save `('gone', null)`; interests unchanged; remove = `'gone'`.

Gone cases (AT18, AT6, AT7):
- Stopped: `stop_profile_link(owner, id)` → check false, save `'gone'`, remove `'gone'`.
- Replaced: `renew_profile_link(owner, id, hashNew)` → old hash: check false, save `'gone'`; new hash: check true.
- Profile deleted: `delete from account_profiles where id = …` → its hash: check false, save `'gone'`.
- Account deleted: `delete from auth.users where id = U3` → U3's hash: check false, save `'gone'`, remove `'gone'`.
- Malformed hash `'abc'`: save `'gone'`, remove `'gone'` (no exception).

Remove (AT15, AT16):
- Filled profile: `remove_profile_link(hashF)` = `'removed'`; the profile, its link and its taps are gone; a second call = `'gone'`.
- Waiting ask (never saved): `remove_profile_link(hashW)` = `'removed'`; the row is gone.

Purge (AT24, AT25):
- A waiting ask whose link has `expires_at = now() - interval '25 hours'`, plus a live link, plus taps at `now() - interval '2 hours'` and `now() - interval '5 minutes'` → `purge_profile_links()` ≥ 2; the expired link is gone, the waiting profile row remains, the live link remains, the old tap is gone and the recent tap remains.

Account deletion (AT26):
- U1 with a waiting ask, a filled profile (saved via `save_profile_link`), a valid link and taps; `delete from auth.users where id = U1` → 0 profiles, 0 links, 0 taps for the captured profile ids; U2's rows untouched.

`src/lib/db/cleanup-script.test.ts`: add `it("purges expired friend links and their taps", () => expect(script).toContain("purge_profile_links"))`. The existing "never deletes accounts" test stays green.

## Done when
- [ ] `npm run check` passes
- [ ] `npm run db:test` and `npm test` pass
- [ ] `npm run db:types` committed with no diff afterwards
- [ ] One commit on `feat/shared-link-profiles`: `T02: Schema: friend functions, purge and cleanup`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- TypeScript wrappers for these functions (T08). `auth:check` (T11).

## Notes / blocked reason
- Pending plan question 1: if the user decides removal is never rate-limited, the senior-developer will update this task before it starts (drop step 3 of `remove_profile_link` and turn the "remove = limited" assertion into "remove = removed"). Build it as written unless this file says otherwise.
