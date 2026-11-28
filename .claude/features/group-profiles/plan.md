# Group profiles: implementation plan

Spec: ./spec.md (`Status: approved`)
Status: building <!-- draft → approved (user only) → building → done -->

## Base
- **PR 1** (Friends & groups, the Friends tab): branch `feat/group-profiles` from `main`. Tasks T01 to T10.
- **PR 2** (Plan for friends): branch `feat/group-profiles-plan`, stacked on `feat/group-profiles`. Tasks T11 to T20.
- PR 1 doesn't merge before T01 (the owner's refreshed BottomNav snapshot with the "people" icon) is committed (U7). Every PR 1 task except T09 can be built before the snapshot arrives.
- Each PR has 10 tasks, within the 3 to 12 guideline. The spec already splits the feature in two (U3).

## Design summary
**PR 1.** A new account-owned table `account_profiles` holds one row per friend or group profile: kind, name, a lowercase name key for per-kind uniqueness, and 1 to 6 places chip ids. It cascades from `auth.users`. Two `service_role` functions write it: create (takes a per-user advisory lock so the 20/10 limits hold under concurrency) and update. Each returns a fixed outcome word and never raises for a duplicate, so no Postgres error quoting a name ever reaches our code. Delete is a plain scoped delete. The pure rules (name normalisation and refusals, interest parsing, limits, sort order, the row line) live in `src/lib/core/profiles.ts`. A dependency-injected flow (`src/lib/flows/profiles.ts`) mirrors My interests: the proxy check header, signed out, unreachable, unavailable and load failed. The screen `/account/profiles` is a static shell with a `<Suspense>` request-time loader, like My interests. One client component lists both sections and hosts an inline add/edit editor and an inline delete confirmation. Two Server Actions (`saveProfile`, `deleteProfile`) call `refresh()` on success. The proxy matcher gains `/account/profiles` by name. Sign-in from the screen returns to it through a third `next` value, `"profiles"`. The bottom nav gains a fourth tab, "Friends", with the snapshot's people icon.

**PR 2.** The setup flow gains a "solo only" mode: no Who step, a 4-step indicator, and Back from the occasion step that leaves the setup. The create form can carry extra hidden `mixIn` fields, one per set, each a comma-joined list of chip ids. On Friends & groups, "Plan for friends" switches to a selection mode (a pure reducer). "Next" snapshots the selected profiles' interests into chip-id arrays (`toMixInSets`), then mounts that setup with the arrays. The nav is hidden through the landing shell's context, now also used on this page. `createSession` and `handleCreateSession` accept the sets only with group size 1. They're validated after `parseSetup` and before any Google call by the neutral `src/lib/core/mix-in.ts`, which knows nothing of profiles, and stored as `sessions.mix_in jsonb` (check: group size 1 and the shape). Mix-ins can only be erased by trigger. The curated deck build takes the union of the creator's chips and the sets. The pool build appends each set as an extra person with chips only. The sets are erased in the same write that builds the creator's deck (only when the session has no pending pool), or that decides the pool (`decide_pool_built` / `decide_pool_fallback`). The picks screen shows a count-only line from `SessionRow.mixInCount`. Session code still imports nothing from accounts or profiles.

## Data model

### Migration 1 (T02): `group_profiles` (PR 1)
File `supabase/migrations/<timestamp>_group_profiles.sql`. The timestamp must be later than every existing migration, e.g. `20261128100000`. Write the file directly, because `migration new` waits on stdin.

```sql
-- A profile name: 1–30 code points, no control characters, no < or >, no contact-like content,
-- no leading/trailing or doubled spaces. The server normalises first; this is the backstop.
create function public.profile_name_ok(n text) returns boolean
  language sql immutable security invoker set search_path = ''
  as $$ select coalesce(
    pg_catalog.char_length(n) between 1 and 30
    and n !~ '[[:cntrl:]<>]'
    and n !~* '(@|http|www\.)'
    and n !~ '[0-9]{7}'
    and n = pg_catalog.btrim(n, ' ')
    and pg_catalog.strpos(n, '  ') = 0,
    false) $$;

create table public.account_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('friend', 'group')),
  name text not null check (public.profile_name_ok(name)),
  name_key text not null check (pg_catalog.char_length(name_key) between 1 and 120),
  interests text[] not null check (public.interest_ids_ok(interests)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index account_profiles_name_unique on public.account_profiles (user_id, kind, name_key);
alter table public.account_profiles enable row level security;
revoke all on public.account_profiles from anon, authenticated;
```
- `interest_ids_ok(text[])` already exists (My interests migration): 1–6 distinct ids matching `^[a-z][a-z0-9_]{0,31}$`. The server checks membership in the 6 places chips.
- `name_key` is computed by the server (`nameKey()` in core: NFC, then `toLowerCase()`). It isn't Postgres `lower()`, whose non-ASCII behaviour depends on the database ctype (D3).

```sql
-- create_account_profile(p_user uuid, p_kind text, p_name text, p_name_key text, p_interests text[]) returns text
--   language plpgsql volatile security invoker set search_path = ''
--   1. if p_user is null → raise exception 'invalid user' using errcode = '22023'
--   2. perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_profiles:' || p_user::text, 0));
--   3. if (select count(*) from public.account_profiles where user_id = p_user and kind = p_kind)
--         >= case p_kind when 'friend' then 20 when 'group' then 10 else 0 end → return 'limit'
--   4. if exists (… where user_id = p_user and kind = p_kind and name_key = p_name_key) → return 'duplicate'
--   5. insert (user_id, kind, name, name_key, interests) values (…); return 'created'
--      (a bad kind/name/interests raises 23514 from the checks; a missing user raises 23503)
--
-- update_account_profile(p_user uuid, p_id uuid, p_name text, p_name_key text, p_interests text[]) returns text
--   1. if p_user is null → raise 22023
--   2. perform the same advisory lock
--   3. select kind into v_kind from public.account_profiles where id = p_id and user_id = p_user for update;
--      if not found → return 'not_found'      (another account's id is indistinguishable from a random one)
--   4. if exists (… where user_id = p_user and kind = v_kind and name_key = p_name_key and id <> p_id) → return 'duplicate'
--   5. update … set name = p_name, name_key = p_name_key, interests = p_interests, updated_at = pg_catalog.now()
--        where id = p_id and user_id = p_user; return 'updated'
--
-- revoke execute on profile_name_ok, create_account_profile, update_account_profile from public, anon, authenticated;
-- grant execute on all three to service_role;
```
Delete is a plain `delete from account_profiles where id = $id and user_id = $user` through PostgREST (`.select("id")` to learn whether a row went).

### Migration 2 (T11): `session_mix_in` (PR 2)
File `supabase/migrations/<timestamp>_session_mix_in.sql`, with a timestamp later than migration 1.

```sql
-- 1 to 5 unnamed interest sets, each 1 to 6 distinct chip-shaped ids. CASE so a non-array is false, not an error.
create function public.mix_in_ok(m jsonb) returns boolean language sql immutable security invoker set search_path = ''
  -- true iff: jsonb_typeof(m) = 'array', 1 ≤ jsonb_array_length(m) ≤ 5, and every element s is an array
  -- with 1 ≤ length ≤ 6 whose elements are all strings matching '^[a-z][a-z0-9_]{0,31}$' and are distinct.
alter table public.sessions add column mix_in jsonb;
alter table public.sessions add constraint sessions_mix_in_ok
  check (mix_in is null or (group_size = 1 and public.mix_in_ok(mix_in)));

-- Mix-ins are set only at insert; an update may only erase them.
create function public.sessions_mix_in_erase_only() returns trigger …
  -- if new.mix_in is not null and new.mix_in is distinct from old.mix_in → raise 'mix-ins can only be erased' (23514)
create trigger sessions_mix_in_erase_only before update of mix_in on public.sessions
  for each row execute function public.sessions_mix_in_erase_only();

-- The creator's deck write. Erases the mix-ins in the same transaction unless a place pool is still pending
-- (the pool build needs them; it erases them when it decides).
create function public.set_participant_deck(p_participant_id uuid, p_deck uuid[]) returns boolean
  language plpgsql volatile security invoker set search_path = ''
  -- select s.id, s.pool_status into v_session, v_status from public.sessions s
  --   join public.participants p on p.session_id = s.id where p.id = p_participant_id for update of s;
  -- update public.picks set deck = p_deck where participant_id = p_participant_id and deck is null;
  -- v_set := found;
  -- if v_set and v_status is distinct from 'pending' then
  --   update public.sessions set mix_in = null where id = v_session and mix_in is not null;
  -- end if;
  -- return v_set;

-- create or replace decide_pool_built and decide_pool_fallback: bodies copied verbatim from
-- 20261116164538_real_places.sql, with `, mix_in = null` added to their `update public.sessions set pool_status = …`.

-- revoke execute on mix_in_ok, sessions_mix_in_erase_only, set_participant_deck from public, anon, authenticated;
-- grant execute on mix_in_ok and set_participant_deck to service_role.
```
- Lock order is the same as `fill_pick` and `decide_pool_*`: the session row first, then picks.
- `create or replace` keeps the existing grants on `decide_pool_*`. The migration restates the revoke/grant lines anyway.
- No cleanup change: mix-ins left on an undecided session go with the session row (spec R22).

## Access control
| Resource | anonymous | holder (own) | another account | session participant | owner | enforced by |
|---|---|---|---|---|---|---|
| `account_profiles` rows | none | read, create, update, delete own, through our server only | none: same response as a missing id | none | dashboard (U8, accepted) | RLS on, no policies, no grants; every query and RPC scoped by `user_id = <getUser().id>` on the server |
| `create_/update_account_profile`, `profile_name_ok` | none | via server | none | none | dashboard | execute revoked from `public, anon, authenticated`; `service_role` only |
| `sessions.mix_in` | none | none (an account doesn't read it) | none | the creator sees only the count line; never the sets | dashboard | server-only table; only `createSession` writes it; only the deck write, the pool decision and session deletion erase it |
| `set_participant_deck`, `mix_in_ok` | none | none | none | via server | dashboard | `service_role` only |

Exact rules:
- Read: `from("account_profiles").select("id, kind, name, interests").eq("user_id", userId)`. Never `name_key`, never `select("*")`.
- Create: `rpc("create_account_profile", { p_user: userId, … })`. Update: `rpc("update_account_profile", { p_user: userId, p_id: id, … })`. Delete: `.delete().eq("id", id).eq("user_id", userId).select("id")`.
- `userId` always comes from `auth.getUser()` in the flow, never from the form.
- Signed out on an action → `redirect(PROFILES_PATH)`, as My interests does.

## Fixed values
In `src/lib/core/profiles.ts` (account side, client-safe; imports only `zod`, `./places` and `./account`):
- `PROFILE_KINDS = ["friend", "group"] as const`; `ProfileKind`.
- `PROFILE_LIMITS = { friend: 20, group: 10 } as const`.
- `PROFILE_NAME_MAX = 30`.
- `PROFILE_INTEREST_IDS = PLACES_CHIP_IDS` (the 6 places chips, same as My interests).
- Form fields: `PROFILE_FIELDS = { id: "id", kind: "kind", name: "name", interest: "interest" } as const`.

In `src/lib/core/account.ts`: `PROFILES_PATH = "/account/profiles"` (next to `ACCOUNT_PATH`, so `core/my-plans.ts` can return to it without naming profile modules).

In `src/lib/core/my-plans.ts`: `NEXT_PROFILES = "profiles"`.

Fixed `logEvent` names added to `src/lib/core/log-event.ts`: `profiles_load_failed`, `profiles_save_failed`, `profiles_delete_failed`.

In `src/lib/core/mix-in.ts` (PR 2, neutral, client-safe; names no account, friend or profile):
- `MIX_IN_FIELD = "mixIn"`, `MIX_IN_MAX = 5`.
- `encodeMixIn(set: readonly string[]): string`: the ids in `PLACES_CHIP_IDS` order, joined with `,`.
- `parseMixIns(values: unknown[], groupSize: number): PlacesChipId[][] | null`:
  - `[]` → `[]`;
  - otherwise null unless all of these hold: `groupSize === 1`; `values.length ≤ 5`; every value is a string of ≤ 64 chars matching `^[a-z_]+(,[a-z_]+)*$`; each split is 1–6 distinct members of `PLACES_CHIP_IDS`.
  - Returns each set in chip order.
- `storedMixIns(raw: unknown): PlacesChipId[][]`: the DB value, re-validated with the same per-set rule; anything malformed → `[]`.
- `mixInChips(own: readonly string[], sets: readonly (readonly string[])[]): string[]`: union, first appearance order.

## Server logic

### PR 1, account side
- `src/lib/core/profiles.ts` (T03):
  - `normaliseProfileName(raw: unknown): { ok: true; name: string; key: string } | { ok: false }`. Steps:
    1. Must be a string of ≤ 200 UTF-16 units.
    2. `normalize("NFC")`.
    3. Refuse if `hasControlChars` (from `text-checks.ts`), or the string matches `/[\p{Cc}  <>]/u`, or `isContactLike`.
    4. Strip leading and trailing U+0020 only, collapse ` {2,}` to one space.
    5. Length in code points (`[...s].length`) must be 1–30.
    6. `key = nameKey(name)` (`name.toLowerCase()`).
  - Every other printable character is allowed (D4).
  - `parseProfileInterests(values: unknown[]): PlacesChipId[] | "missing" | null`: `[]` → `"missing"`; more than 6, duplicates, non-strings or unknown ids → `null`; else chip order.
  - `parseProfileSave(input: { id: unknown; kind: unknown; name: unknown; interests: unknown[] })` →
    - `{ op: "create"; kind; name; key; interests }` when `id` is null or `""` and `kind` ∈ `PROFILE_KINDS`;
    - `{ op: "update"; id; name; key; interests }` when `id` is a `z.uuid()` (kind ignored);
    - or `{ error: "name_invalid" | "interests_missing" | "invalid" }`. Check order: id/kind shape (`invalid`), then name, then interests.
  - `sortProfiles(rows)`: by `name.toLowerCase()` with `localeCompare(…, "en")`, ties by `name`, then `id`. `splitProfiles(rows) → { friends, groups }`, each sorted.
  - `interestLabels(ids)`: `"Eat, Games"` (chip order, `chipLabel`). `profileLine(p)`: `` `${p.name} · ${interestLabels(p.interests)}` ``.
  - `ProfileRow = { id: string; kind: ProfileKind; name: string; interests: PlacesChipId[] }`. `toProfileRow(raw: unknown): ProfileRow | null`: drops unknown kinds and filters interests to known chips; a row left with 0 interests is dropped.
  - `ProfileActionState = { kind: "idle" } | { kind: "saved" } | { kind: "deleted" } | { kind: "name_invalid" } | { kind: "name_taken" } | { kind: "interests_missing" } | { kind: "limit" } | { kind: "not_found" } | { kind: "failed" }`; `PROFILE_IDLE`.
- `src/lib/db/profiles.ts` (T04, `server-only`): `listProfiles(userId): Promise<unknown[]>`, `createProfile(userId, p): Promise<"created" | "limit" | "duplicate">`, `updateProfile(userId, id, p): Promise<"updated" | "not_found" | "duplicate">`, `deleteProfile(userId, id): Promise<boolean>`.
  - Every error throws `new Error("account_profiles")` only, never the PostgrestError, which can quote the row.
  - An unknown RPC return value also throws that error.
- `src/lib/flows/profiles.ts` (T04), dependency-injected and free of `server-only`:
  - `loadProfiles(deps: { available; auth; proxyCheck; googleFailed; list(userId); log })` → `ProfilesView = { kind: "unavailable" } | { kind: "unreachable" } | { kind: "load_failed" } | { kind: "signed_out"; googleFailed: boolean } | { kind: "signed_in"; profiles: ProfileRow[] }`. Same order as `loadInterests`: unavailable → `proxyCheck !== "ok"` (log `account_check_failed`) → getUser → signed out → list (throws → `profiles_load_failed`, `load_failed`, no partial list).
  - `handleSaveProfile(deps: { available; auth; create; update; log }, input)` → `ProfileActionState | { kind: "signed_out" }`:
    1. Unavailable → `signed_out`.
    2. `parseProfileSave`: `name_invalid` / `interests_missing` → that state; `invalid` → `failed`. No auth call, no DB, no log.
    3. getUser: unreachable → log `account_check_failed`, `failed`; no user → `signed_out`.
    4. Call create/update: `created`/`updated` → `saved`; `duplicate` → `name_taken`; `limit` → `limit`; `not_found` → `not_found`; throws → log `profiles_save_failed`, `failed`.
  - `handleDeleteProfile(deps: { available; auth; remove; log }, input: { id: unknown })`: a non-uuid id → `not_found` without a DB call (after the user check); `true` → `deleted`; `false` → `not_found`; throws → `profiles_delete_failed`, `failed`.
- `src/lib/auth/profiles.ts` (T04, `server-only`): `loadProfilesView()`. Reads `PROXY_CHECK_HEADER` and `googleFailed = parsePlansNotice(notice cookie) === "google_failed"`, then calls `loadProfiles` with `listProfiles` and `logEvent`. It awaits `connection()` first, like `loadPlansView`.
- `src/app/account/profiles/actions.ts` (T07, `"use server"`, two async exports only):
  - `saveProfile(_prev, formData)`: reads `formData.get(id|kind|name)` and `formData.getAll(interest)`.
  - `deleteProfile(_prev, formData)`: reads `formData.get(id)`.
  - Both: `signed_out` → `redirect(PROFILES_PATH)`; `saved` / `deleted` / `not_found` → `refresh()`, then return the state. No try/catch, because the flows catch their own errors.
- Proxy (T05): `matcher: ["/account", "/account/interests", "/account/plans", "/account/profiles"]`. The one-shot notice also expires on `/account/profiles` loads, because that page shows `google_failed`.
- Sign-in return (T06):
  - `afterSignInPath({ pendingSave, next })`: a pending save → the save route; `next === "plans"` → `/account/plans`; `next === "profiles"` → `/account/profiles`; else `/account`.
  - The Google start accepts `next` ∈ {plans, profiles} and stores it in `acct_next`. The callback reads either value.
  - `GoogleButton` / `PasswordForm` / `SignedOutView` take `next?: "plans" | "profiles"` and render `{next && <input type="hidden" name="next" value={next} />}`.

### PR 2, session side (never imports `@/lib/auth`, `core/account`, `core/profiles`, `core/friends-plan`, `flows/profiles`, `db/profiles`)
- `handleCreateSession` (T14) input gains `mixIn?: unknown[]`.
  - After `parseSetup`: `const mixIns = parseMixIns(input.mixIn ?? [], setup.groupSize); if (mixIns === null) return { ok: false, error: "failed" }`. No log, before any area work.
  - `insertSession` row gains `mixIns: PlacesChipId[][] | null` (null when `[]`). `db/create-session.ts` adds `...(row.mixIns ? { mix_in: row.mixIns } : {})`, so the insert object for sessions without sets is unchanged.
  - `src/app/actions.ts` passes `mixIn: formData.getAll(MIX_IN_FIELD)`.
- Curated deck (T15):
  - `ParticipantPick` gains `mixIns: string[][]`. `getPickForBuild` reads the participant's session's `mix_in` (second query by `session_id`) through `storedMixIns`.
  - `buildParticipantDeck` uses `toCatalogueCategories(mixInChips(pick.categories, pick.mixIns))`. `matchedIds` is unchanged: free text stays the creator's own (A6).
  - `setParticipantDeckIfUnset` becomes `rpc("set_participant_deck", { p_participant_id, p_deck })` → `data === true ? "set" : "already_set"`.
- Pool (T16):
  - `getPoolBuildInputs` also selects `mix_in`, and returns `people: withMixInPeople(people, storedMixIns(row.mix_in))`.
  - `withMixInPeople(people, sets)` in `flows/build-pool.ts` returns `people` itself (same reference) when `sets` is empty. Otherwise it returns `[...people, ...sets.map((chips, i) => ({ key: \`mix-${i + 1}\`, chips, freeText: null, query: null }))]`.
  - `buildPool` is unchanged: `planGroupSearches`, `labelOrder` ("person 1…N"), fairness, ≤ 3 searches and the fallback all work on N people.
- Picks line (T17):
  - `SessionRow` gains `mixInCount: number`. `toSessionRow` computes it from `mix_in` (array length, else 0) and never keeps the sets.
  - `page.tsx` passes `mixInCount` to `PicksView`, and on to `PicksForm`.
- Setup solo-only mode (T12/T18):
  - `initialFlow(prefill, today, opts?: { soloOnly?: boolean })` with `soloOnly` → `who = { tile: "me", size: 1 }`, `soloOnly: true`.
  - Reducer: `occasion` → step 2 when `soloOnly`; `back` from step 2 → 0 when `soloOnly`.
  - `stepIndicator(step, soloOnly = false)`: solo-only shows `1/2/3/4 of 4` for steps 0/2/3/4.
  - `SetupFlow` gains `mixIn?: { sets: readonly (readonly string[])[]; onBack(): void }`. It enables `soloOnly`, gives the occasion `ChoiceScreen` `onBack={mixIn.onBack}`, and passes `mixIn={sets.map(encodeMixIn)}` to `CreateForm`, which renders `<input type="hidden" name={MIX_IN_FIELD} value=…>` per set after the setup fields.
  - `LandingShell` gains `useSetupClosed()` (context `{ opened, closed }`) and the alias export `SetupShell`.

### PR 2, account side
- `src/lib/core/friends-plan.ts` (T13, client-safe):
  - `PlanState = { mode: "list" } | { mode: "select"; selected: string[]; full: boolean } | { mode: "setup"; selected: string[]; sets: PlacesChipId[][] }`.
  - Actions: `start` (list → select, empty), `toggle id` (≤ 5; a sixth sets `full: true` and changes nothing; `full` is also true whenever 5 are selected), `cancel` (select → list), `next(profiles)` (needs ≥ 1; sets = `toMixInSets(selected, profiles)`), `back` (setup → select, selection kept), `reset` (→ list).
  - `toMixInSets(selectedIds, profiles: ProfileRow[]): PlacesChipId[][]`: in R11 list order (friends then groups, each sorted); ids not in `profiles` are skipped; returns fresh arrays of chip ids only.
  - `showPlanButton(profiles) = profiles.length > 0`.
- `src/app/account/profiles/friends-planner.tsx` (T19) is the only account file that imports `@/app/setup/setup-flow`. It passes `SetupFlow` exactly `mixIn={{ sets: state.sets, onBack: … }}`.

## Integrations
- **OpenAI (ranking, PR 2):** each set reaches `rank` only as `{ label: "person k", chips: [chip labels], text: null }` through the existing `buildPool`. No names, ids or keys (`mix-1` is never sent; labels come from `labelOrder`). The per-person `interpret` call is unchanged: sets never reach it.
- **Google Places (PR 2):** sets only add kinds to `planGroupSearches`. Text Search requests carry kinds and bounds as today. Nothing else changes.
- **Profiles (PR 1):** none. Names and interests never reach OpenAI, Google or analytics.

## UI
**`/account/profiles`** (T07/T08, PR 1; title "Friends & groups · Swipe it out"):
- The page shell is `AppShell current="/account/profiles"` (T09). PR 2 (T19) switches it to `SetupShell nav={<AppNav current="/account/profiles" />}`. Same `MAIN` class string, `<Suspense>` inside `<main>`.
- States:
  - unavailable → `UnavailableView`;
  - unreachable → `UnreachableView retryHref={PROFILES_PATH}`;
  - load_failed → `ProfilesLoadFailedView` ("Couldn't load your friends and groups right now. Please try again." `role="alert"`, "Try again" link to `/account/profiles`, "Back to your account");
  - signed_out → `SignedOutView googleFailed={v.googleFailed} next="profiles" extra="Sign in to save friends and groups."`;
  - signed_in → `ProfilesView profiles={v.profiles}`.
- `ProfilesView` (server): `<ReloadOnRestore />`, `ScreenHeader title="Friends & groups"` (no subtitle), `<ProfilesList profiles=… />`, "Back to your account" link.
- `ProfilesList` (client, re-keyed on hide like `InterestsForm`). Two sections, each `<section aria-labelledby>`:
  - an `h2` "Friends" / "Groups" (`text-row-title`);
  - a `<ul>` of rows, each showing `profileLine(p)` (`text-body text-ink`) with "Edit" and "Delete" text buttons (`min-h-12 text-body-sm text-ink-muted underline underline-offset-4`);
  - or the empty prompt "No friends saved yet." / "No groups saved yet." (`text-body-sm text-ink-muted`);
  - then a `SecondaryButton` "Add a friend" / "Add a group".
- One editor open at a time: `editing: { kind; id: string | null } | null`. The editor replaces the add button (add) or the row (edit) and contains:
  - `TextInput id="profile-name" name="name" label="Name" help="A first name or nickname is enough." maxLength={60} autoComplete="off"`;
  - the 6 `PickTile`s (same `TILES` list as My interests, `role="group" aria-label="Interests"`) plus hidden `interest` inputs;
  - hidden `id` (edit) or `kind` (add);
  - `PrimaryButton` "Save" ("Saving…" while pending) and `SecondaryButton` "Cancel";
  - inline `role="alert"` errors: name_invalid "Use 1 to 30 letters. No emails, links or phone numbers."; name_taken "You already have a friend called that." / "You already have a group called that."; interests_missing "Pick at least one."; limit "You can save up to 20 friends." / "You can save up to 10 groups."; not_found / failed "That didn't save. Try again."
- Delete: the row shows "Delete Sam? This can't be undone." with `DangerButton` "Delete" (submits `deleteProfile` with a hidden `id`) and `SecondaryButton` "Cancel".
- Below both sections: `<p role="status" aria-live="polite">` with "Saved." / "Deleted.". Failures after a delete show "That didn't save. Try again." (`role="alert"`).
- Ref guard (`busy` + `guardSubmit`) on every form.
- On `saved`/`deleted`, the editor or confirmation closes. `refresh()` brings the new list.

**PR 2 additions** (T19):
- With ≥ 1 profile, a `PrimaryButton` "Plan for friends" sits above the sections. Tapping it calls `opened()` (hides the nav) and dispatches `start`.
- Select mode:
  - `h2` "Who are you planning for?";
  - both sections with each row a `PickTile` (emoji 🙂 friend / 👥 group, label = name, `selected`, `disabled` when `full && !selected`);
  - "Up to 5 at a time." (`text-body-sm text-ink-muted`, shown while `full`);
  - `PrimaryButton` "Next" (`disabled` when 0 selected) and `SecondaryButton` "Cancel" (dispatch `cancel`, call `closed()`);
  - no Edit/Delete/Add/editor, and no "Back to your account".
- Setup mode: only `<SetupFlow mixIn={{ sets, onBack: () => dispatch({ type: "back" }) }} />`.
- Leaving the page (Activity hide) re-keys `SetupShell` → list mode, nav shown.

**Picks screen** (T17): when `mixInCount > 0`, a `text-body text-ink-muted` line under the chips heading in `picks-form.tsx`: "We'll mix in the interests of 1 saved friend or group." or "We'll mix in the interests of N saved friends and groups."

**Bottom nav** (T09):
- Four tabs: Plans `/`, Friends `/account/profiles` (icon `people`), Interests (`/account/interests`; label shortened, screen title stays "My interests"), My account. `grid-cols-4`.
- The people icon's SVG paths and any layout change are copied from the refreshed snapshot (T01), not drawn.

## Privacy enforcement
1. **No personal data / third-party names (new exception):**
   - Names live only in `account_profiles` (cascade from `auth.users`).
   - They reach the browser only in the holder's own signed-in page payload. The flows return only fixed states, and the logs carry only fixed names.
   - The DB layer throws fixed errors, and duplicates come back as words, not 23505 messages.
   - Scans (T10): no `console.` in profile modules; session code, `src/lib/llm`, `src/lib/places`, My Plans and llm-call-log never name profile modules or tables.
   - PR 2: `toMixInSets` returns chip arrays only (unit test); the create post carries chip ids only (scan + manual AT25).
2. **Swipes:** unchanged; solo.
3. **Results:** unchanged; solo.
4. **Seats:** group size 1; `mix_in` is allowed only with `group_size = 1` (DB check and `parseMixIns`).
5. **Retention:**
   - Profiles are kept until the holder deletes them or the account (cascade; pgTAP).
   - `mix_in` is erased in `set_participant_deck` (no pending pool), `decide_pool_built` and `decide_pool_fallback` (pgTAP), or deleted with the session.
6. **Server-only:** RLS on, no policies, no grants; functions are `service_role` only (pgTAP, auth:check). Session code never reads the sign-in. The account page imports only the setup UI, which posts to the existing action.
7. **Analytics:** `/account/profiles` has no query string; the setup changes no URL. No events.

## Ops & config
- No new dependencies, env vars, hosted services, scheduled jobs or dashboard steps.
- **Deploy PR 1:** T01 snapshot committed → `npx supabase db push` (creates `account_profiles` and its functions) → `npm run auth:check` against hosted (the new profiles checks) → merge. Tell password testers in person that the owner can see their friend and group profiles (U8).
- **Deploy PR 2:** `npx supabase db push` (adds `sessions.mix_in`, `set_participant_deck`, replaces `decide_pool_*`) **before** merge, because the new deck build calls `set_participant_deck`. The old code on `main` works against the new schema: it never writes `mix_in`, and the replaced functions keep their behaviour. Then merge.

## Decisions & risks
- **D1: Sets travel as repeated `mixIn` form fields, each a comma-joined list of chip ids.** `formData.getAll` keeps them flat and Zod-free to parse, and a post from `/` carries none, so its fields are unchanged.
- **D2: `sessions.mix_in jsonb`, not a new table.** It's erased with one `update`, deleted with the session for free, and the DB check ties it to group size 1. Postgres arrays can't hold ragged sets.
- **D3: Case-insensitive uniqueness uses a server-computed `name_key`** (NFC + `toLowerCase()`) with a unique index, not Postgres `lower()`, whose non-ASCII behaviour depends on the database's ctype. Vitest pins the rule.
- **D4: Name refusals are exactly R6's list** (control and line-separator characters, `<`, `>`, contact-like, length, duplicates). Other printable punctuation (`!`, `,`, `/`) is accepted. R6's allowed list is read as examples, not an allowlist.
- **D5: Limits are enforced in SQL under a per-user advisory lock**, so two concurrent adds can't make 21 friends.
- **D6: Another account's id = a random id = `not_found`.** The screen shows "That didn't save. Try again." and refreshes. Not logged (not a failure).
- **D7: The curated deck is built at submit in every session, places included**, so `set_participant_deck` erases the sets only when no pool is pending. Otherwise the pool decision erases them.
  - **Risk:** if the submit-time deck build fails in a places session and the pool is decided before the repair build, the repaired fallback deck uses the creator's chips only. It's rare, and the sets are gone as R22 requires. Accepted.
- **D8: Profiles show the `google_failed` notice like My Plans** (sign-in returns there), so the proxy also expires the notice on `/account/profiles` loads.
- **D9: The nav is hidden through the landing shell's context**, extended with `closed()` and aliased `SetupShell`, rather than a second shell component. One re-key-on-hide implementation covers both pages.
- **D10: `PROFILES_PATH` lives in `core/account.ts`** so `afterSignInPath` (in `core/my-plans.ts`) can return there while My Plans code still never names profile modules.
- **D11: The PR 1 list refreshes with `refresh()`** after a save or delete, as My Plans' Remove does, rather than returning the list from the action.
- **Risk (nav fit):** four tabs at 320 px give each label about 65 to 73 px. "My interests" in 13 px semibold likely needs about 75 to 85 px, so R13/AT3 ("one line at 320 px") may fail. Resolved: the tab label becomes "Interests" (spec U9).
- **Risk (AT27 wording):** the picks form needs at least 3 chips, so "the creator picks Eat only" can't happen through the UI. T15 tests the union with stored picks `["eat"]` directly, plus a realistic 3-chip case.

## Acceptance test mapping
| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T07, T09 | unit (source) + manual | `profiles-copy.test.ts` (title, sections, empty prompts); `nav.test.ts` (Friends current); manual M1 |
| AT2 | T09 | unit | `nav.test.ts`, `shell-scan.test.ts`, `shell-pages.test.ts`; manual M2 |
| AT3 | T09 | manual | M3 (320 px, 48 × 48, 200% zoom) |
| AT4 | T04, T08 | unit + manual | `flows/profiles.test.ts` "saves create"; `profiles-copy.test.ts` (status notice); manual M4 (reload) |
| AT5 | T03 | unit | `core/profiles.test.ts` "sorts case-insensitively" |
| AT6 | T03, T02 | unit + DB | `core/profiles.test.ts` "normalises spaces", "length bounds"; `supabase/tests/group_profiles.test.sql` |
| AT7 | T03, T02 | unit + DB | `core/profiles.test.ts` "refuses contact-like and markup", "accepts scripts and emoji"; pgTAP |
| AT8 | T03, T02, T04 | unit + DB | `nameKey`; pgTAP "duplicate per kind"; flow maps `duplicate` → `name_taken` |
| AT9 | T03, T02 | unit + DB | `parseProfileInterests`; pgTAP interests checks |
| AT10 | T02, T04, T08 | DB + unit | pgTAP limits (20/10); flow `limit`; copy test |
| AT11 | T02, T04 | DB + unit | pgTAP update + refused update unchanged; flow `update` |
| AT12 | T08 | unit (source) + manual | `profiles-copy.test.ts` (confirm copy, DangerButton); manual M5 |
| AT13 | T06, T07 | unit + manual | `my-plans.test.ts` `afterSignInPath`; `sign-in-return.test.ts`; `profiles-copy.test.ts` signed-out case; manual M6 |
| AT14 | T02, T04 | DB + unit | pgTAP cross-account update/delete; `flows/profiles.test.ts` "other account equals random id" |
| AT15 | T04, T07 | unit | `flows/profiles.test.ts` view states; `profiles-copy.test.ts` page switch |
| AT16 | T05 | unit | `proxy.test.ts`; `accounts-separation.test.ts` matcher regex |
| AT17 | T04, T07, T10 | unit + manual | flow log assertions (forced throw logs only `profiles_save_failed`); `profiles-routes.test.ts` (no console, no searchParams); `accounts-separation.test.ts`; manual M7 (history, logs) |
| AT18 | T02, T10 | DB + script | pgTAP cascade; `scripts/auth-check.mjs` "group-profiles: profiles go with the account" |
| AT19 | T10, T02 | unit + DB | `accounts-separation.test.ts` group-profiles scans; pgTAP grants |
| AT20 | T13, T19 | unit + manual | `core/friends-plan.test.ts` "start"; `showPlanButton`; `profiles-plan.test.ts` (source); manual M8 |
| AT21 | T13 | unit + manual | `core/friends-plan.test.ts` "five max", "next disabled at zero", "cancel"; manual M8 |
| AT22 | T12, T18, T19 | unit + manual | `core/setup-flow.test.ts` "solo-only steps"; `setup-copy.test.ts`; manual M9 |
| AT23 | T19 | unit (source) + manual | `profiles-plan.test.ts` (page uses `SetupShell`); `landing-shell.test.ts`; manual M10 |
| AT24 | T14, T16 | unit + manual | `create-session.test.ts` "stores mix-ins"; `build-pool.test.ts` "mix-ins plan as extra people"; manual M11 |
| AT25 | T13, T18, T20 | unit + manual | `toMixInSets` returns chip arrays only; `setup-copy.test.ts` hidden fields; manual M12 (DevTools) |
| AT26 | T16 | unit | `build-pool.test.ts` "ranking sees person 1 to 3, chips only" |
| AT27 | T15 | unit | `build-participant-deck.test.ts` "mix-ins widen the curated categories" |
| AT28 | T11, T17 | DB + manual | pgTAP `session_mix_in.test.sql` erase cases; manual M13 |
| AT29 | T20 | unit + manual | `accounts-separation.test.ts` (snapshot/results never name mix-ins); `setup.test.ts` `prefillFrom` unchanged; manual M14 |
| AT30 | T13 | unit + manual | `core/friends-plan.test.ts` "sets fixed at next"; manual M15 |
| AT31 | T12, T14 | unit + manual | `core/mix-in.test.ts` refusals; `create-session.test.ts` "invalid mix-ins touch nothing"; manual M16 |
| AT32 | T14 | unit | `create-session.test.ts` "mix-ins need no account" |
| AT33 | T20 | unit | `accounts-separation.test.ts` group-profiles PR 2 scans |
| AT34 | T20 | manual | M17 (a second browser sees the full screen) |
| AT35 | T14, T16, T12, T18 | unit + manual | `create-session.test.ts` "no mix-ins: insert unchanged"; `build-pool.test.ts` "no mix-ins: same people"; `interpret.test.ts` fixture untouched; setup-flow standard tests unchanged; manual M18 |
| AT36 | T14 | unit | `create-session.test.ts` "failures with mix-ins log only session_create_failed" |

### Manual checks (for the PRs; local Supabase, a password tester from the dashboard)
PR 1:
- M1: Sign in, tap Friends. `/account/profiles` shows "Friends & groups", both empty prompts, four tabs with Friends filled and `aria-current="page"`, and the tab title "Friends & groups · Swipe it out".
- M2: On `/`, `/account`, `/account/interests` and `/account/plans`, the four tabs are in order with the right current tab, and hovering Friends makes no request. A `/s/<code>` view has no nav.
- M3: At 320 px wide (DevTools), all four labels are on one line, untruncated, and each tab is ≥ 48 × 48. At 200% text zoom, the labels wrap without clipping.
- M4: Add friend "Sam" (Eat, Games) and group "Climbing crew" (Parks). "Saved." is announced (VoiceOver/NVDA or the accessibility tree), and both rows are still there after a reload.
- M5: Delete Sam: the confirmation copy shows. Cancel keeps the row. Delete removes it, shows "Deleted.", and a reload doesn't bring it back.
- M6: Signed out, open `/account/profiles`: sign-in view, Friends current, no profile hint. Password sign-in lands on `/account/profiles`; Google sign-in (Testing-mode tester) does too.
- M7: Add, edit and delete with DevTools open. History has one entry and the URL never changes. `npm run dev` output shows no name. Stopping the DB mid-save shows "That didn't save. Try again." and logs only `[preferences] profiles_save_failed`.

PR 2:
- M8: With 3 profiles, "Plan for friends" shows the selection heading, hides the nav and removes Edit/Delete/Add. With 6 profiles and 5 selected, the sixth is disabled and "Up to 5 at a time." shows. Next is disabled at 0. Cancel shows the list and the nav. With 0 profiles, there's no button.
- M9: Select Sam and Climbing crew, then Next: "1 of 4", then When? "2 of 4", Which day? "3 of 4", Where "4 of 4", no Who. Back from the occasion step shows the selection kept. The URL and title never change.
- M10: Open the setup at When?, tap browser back (or another tab), then return to Friends: list mode, nav shown.
- M11: Submit Where with an area: the picks screen shows "We'll mix in the interests of 2 saved friends and groups.". After submitting picks, the pool builds (needs a Google key locally; otherwise it falls back to curated).
- M12: DevTools → Network → the create POST: URL `/account/profiles`, no query; the body holds the setup fields and `mixIn` values like `eat,games` only, with no name, profile id or user id.
- M13: After the pool is decided (or after picks in a curated session), `select mix_in from sessions where code = '<code>'` is null, and the picks line is gone.
- M14: Finish the session, Save to My Plans, then Swipe again: results show own likes; `select match_ids from saved_plans` has no set data; the setup opens with "Just me" and 5 steps.
- M15: Select Sam (Eat), Next. In another tab, edit Sam to Parks. Submit Where: `mix_in` is `[["eat"]]` (check with psql before picks).
- M16: In DevTools, edit the hidden `mixIn` to `bowling` (or add a sixth) and submit: "Something went wrong. Try again?" shows, the answers are kept, no session row is created, and nothing is logged.
- M17: Open that session link in a second browser: the full screen with only the occasion.
- M18: Create sessions from `/` with Just me, The two of us and Double date: Who's coming? is unchanged, and the create POST has no `mixIn` field.

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Commit the refreshed BottomNav snapshot (owner) | sonnet | owner | A | todo |
| T02 | Schema: account_profiles with pgTAP | sonnet | none | A | todo |
| T03 | Core profile rules and fixed values | sonnet | none | A | todo |
| T04 | Profiles data layer, flows and loader | sonnet | T02, T03 | B | todo |
| T05 | Proxy: match /account/profiles | sonnet | T03 | B | todo |
| T06 | Sign-in returns to Friends & groups | sonnet | T03 | B | todo |
| T07 | Friends & groups page, actions and list | sonnet | T04, T06 | C | todo |
| T08 | Add, edit and delete on Friends & groups | sonnet | T07 | D | todo |
| T09 | Friends tab in the bottom nav | sonnet | T01, T07 | D | todo |
| T10 | PR 1 scans, auth:check and docs | sonnet | T05, T08, T09 | E | todo |
| T11 | Schema: sessions.mix_in and erase points | sonnet | T10 (PR 1 branch) | F | todo |
| T12 | Core mix-in rules and the solo-only setup reducer | sonnet | T10 | F | todo |
| T13 | Core Plan for friends selection | sonnet | T12 | G | todo |
| T14 | Create path accepts mix-ins | sonnet | T11, T12 | G | todo |
| T15 | Curated deck takes the mix-ins | sonnet | T11, T12 | G | todo |
| T16 | Pool build counts the mix-ins as people | sonnet | T11, T12 | G | todo |
| T17 | Picks screen count line | sonnet | T11 | G | todo |
| T18 | Setup solo-only mode in the UI | sonnet | T12 | G | todo |
| T19 | Plan for friends on Friends & groups | sonnet | T13, T14, T18 | H | todo |
| T20 | PR 2 scans and docs | sonnet | T15, T16, T17, T19 | I | todo |

Parallelism: tasks in a group touch disjoint files and may run concurrently only in separate worktrees or cloud sessions. T05 and T10 both edit `accounts-separation.test.ts` (sequential by dependency). T07 creates `page.tsx`; T09 wraps it (after T07); T19 changes its shell (after T09).

## Questions for the user
1. **Answered (U9): option (a), the tab label becomes "Interests".** The fourth tab may not fit at 320 px. With four tabs, each label gets about 65 to 73 px, and "My interests" probably needs more, so bottom-nav R13 / AT3 ("one line at 320 px") would fail. Options:
   - (a) **Recommended:** the owner shortens that tab's label to "Interests" in the snapshot refresh (the screen keeps its "My interests" title; a one-line spec amendment to R1 and bottom-nav R1);
   - (b) the owner's snapshot solves it by layout only (narrower gutters or smaller type), verified at T09, and the label is only shortened if it still doesn't fit;
   - (c) allow two-line labels at 320 px (amend R13).
