# Shared-link profiles: implementation plan

Spec: ./spec.md (`Status: approved`)
Status: draft <!-- draft → approved (user only) → building → done -->

## Base
- Branch `feat/shared-link-profiles` (already created from `main`, which has group-profiles PR 1 and PR 2 merged). One PR, tasks T01 to T11.

## Design summary
Waiting asks and link-filled friends are ordinary rows of `account_profiles`, marked by a new column `source` (`'holder'` today, `'link'` for rows made by "Ask a friend"). A waiting ask is a `'link'` row whose `interests` is null; that makes the name uniqueness (R2) and the 20-friend limit (R3) hold through the existing unique index and count, with no second table to keep in step. A new table `profile_links` holds at most one live link per profile: the SHA-256 hex of the code and `expires_at` (30 days). `profile_link_taps` holds the hourly save/remove limit. Both cascade from `account_profiles`, which cascades from `auth.users`, so account deletion, profile deletion and "Remove my answers" take everything in one statement. Every read and write goes through `service_role` SQL functions that return a fixed outcome word (never raise on a normal refusal), so no Postgres error quoting a name reaches our code. The holder side (`/account/profiles`) gains "Ask a friend", waiting and filled rows with New link / Stop link / Rename / Delete, and the R18 line, through a new dependency-injected flow `src/lib/flows/profile-links.ts` and two Server Actions. The friend side is a new anonymous route `/f/[code]`: a static shell plus a `<Suspense>` request-time check, a client form of the 6 chips (none pre-selected), and one Server Action that saves or removes by hashed code. It never calls `cookies()`, never imports `src/lib/auth`, session code or the shell, and every failure renders one "doesn't work" screen. `next.config.ts` sends `no-store` and `X-Robots-Tag: noindex` for `/f/…`, and analytics masks `/f/<code>`. Plan for friends is unchanged: it already copies chip ids at "Next", and waiting asks never reach it because the loader returns them separately (`asks`) from the plannable `profiles`.

## Data model

### Migration 1 (T01): `profile_links`
File `supabase/migrations/20261203100000_profile_links.sql` (write it directly; `migration new` waits on stdin).

```sql
-- A profile made through a friend link is marked 'link'; until the friend saves, its interests are null.
alter table public.account_profiles
  add column source text not null default 'holder' check (source in ('holder', 'link'));
-- The inline check from the group-profiles migration is named account_profiles_interests_check
-- (verify: select conname from pg_constraint where conrelid = 'public.account_profiles'::regclass and contype = 'c').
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

Holder functions (all `language plpgsql volatile security invoker set search_path = ''`, raise `22023` when `p_user` is null, revoked from `public, anon, authenticated`, granted to `service_role`). "Lock the account" means `perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_profiles:' || p_user::text, 0));`, the same key as `create_account_profile`, so all limit and name checks of one account are serialised.

```
list_account_profiles(p_user uuid)
  returns table (id uuid, kind text, name text, interests text[], source text, link_valid boolean)
  language sql stable:
  select p.id, p.kind, p.name, p.interests, p.source,
         exists (select 1 from public.profile_links l where l.profile_id = p.id and l.expires_at > pg_catalog.now())
    from public.account_profiles p where p.user_id = p_user;
  (No timestamps leave the database.)

create_profile_ask(p_user uuid, p_name text, p_name_key text, p_code_hash text) returns text
  1. null user → 22023; p_code_hash null or !~ '^[0-9a-f]{64}$' → 22023
  2. lock the account
  3. friends := count(*) where user_id = p_user and kind = 'friend'      (waiting asks included)
     if friends >= 20 → return 'limit'
  4. if count(*) where user_id = p_user and source = 'link' and interests is null >= 5 → return 'waiting_limit'
  5. if exists (user_id = p_user and kind = 'friend' and name_key = p_name_key) → return 'duplicate'
  6. insert account_profiles (user_id, kind, name, name_key, interests, source)
       values (p_user, 'friend', p_name, p_name_key, null, 'link') returning id into v_id
     insert profile_links (profile_id, code_hash, expires_at) values (v_id, p_code_hash, now() + interval '30 days')
     return 'created'
  (A bad name raises 23514 from the existing check; the flow validates first.)

renew_profile_link(p_user uuid, p_id uuid, p_code_hash text) returns text      -- "New link"
  1. null user / bad hash → 22023
  2. perform 1 from account_profiles where id = p_id and user_id = p_user and source = 'link' for update;
     if not found → return 'not_found'
  3. delete from profile_link_taps where profile_id = p_id;        -- a new link starts a fresh hourly budget
  4. insert into profile_links (profile_id, code_hash, expires_at) values (p_id, p_code_hash, now() + interval '30 days')
       on conflict (profile_id) do update set code_hash = excluded.code_hash,
         expires_at = excluded.expires_at, created_at = pg_catalog.now();
     return 'renewed'     (the old hash is gone in the same statement)

stop_profile_link(p_user uuid, p_id uuid) returns text                          -- "Stop link"
  1. null user → 22023
  2. perform 1 … where id = p_id and user_id = p_user and source = 'link' for update; not found → 'not_found'
  3. delete from profile_links where profile_id = p_id; return 'stopped'  (also 'stopped' when there was no link)

rename_account_profile(p_user uuid, p_id uuid, p_name text, p_name_key text) returns text   -- filled link rows only
  1. null user → 22023
  2. lock the account
  3. perform 1 … where id = p_id and user_id = p_user and source = 'link' and interests is not null for update;
     not found → 'not_found'
  4. duplicate name_key among the user's 'friend' rows with id <> p_id → 'duplicate'
  5. update set name, name_key, updated_at = now() where id = p_id and user_id = p_user; return 'renamed'

update_account_profile (create or replace, same signature): identical to today except step 3 selects
  `where id = p_id and user_id = p_user and source = 'holder' for update`, so a link row answers
  'not_found' and its interests can't be changed by the holder (R7).
```
`create_account_profile` is unchanged: its rows default to `source = 'holder'`, and its friend count already includes waiting asks. Delete stays the plain scoped PostgREST delete in `src/lib/db/profiles.ts`; the cascade removes the link and taps.

### Migration 2 (T02): `profile_links_friend`
File `supabase/migrations/20261203110000_profile_links_friend.sql`. Friend functions take only a code hash; none takes a user or profile id. All `security invoker set search_path = ''`, revoked from `public, anon, authenticated`, granted to `service_role`. A live link is `code_hash = p_code_hash and expires_at > pg_catalog.now()`. Qualify every column with a table alias (output column names would otherwise clash in PL/pgSQL).

```
check_profile_link(p_code_hash text) returns boolean   language sql stable
  select coalesce(p_code_hash ~ '^[0-9a-f]{64}$', false)
     and exists (select 1 from public.profile_links l where l.code_hash = p_code_hash and l.expires_at > pg_catalog.now())

save_profile_link(p_code_hash text, p_interests text[]) returns table (outcome text, valid_until timestamptz)
  plpgsql volatile:
  1. hash null or malformed → return query select 'gone', null::timestamptz
  2. select l.profile_id, l.expires_at into v_profile, v_until from public.profile_links l
       where l.code_hash = p_code_hash and l.expires_at > now() for update;
     not found → 'gone', null
  3. if (select count(*) from public.profile_link_taps t where t.profile_id = v_profile
           and t.created_at > now() - interval '1 hour') >= 10 → 'limited', null
  4. insert into public.profile_link_taps (profile_id) values (v_profile)
  5. update public.account_profiles p set interests = p_interests, updated_at = now()
       where p.id = v_profile and p.source = 'link'
     (invalid interests raise 23514 from the check; the flow validates first)
  6. return 'saved', v_until

remove_profile_link(p_code_hash text) returns text   plpgsql volatile
  1. hash null or malformed → 'gone'
  2. same live-link lookup `for update`; not found → 'gone'
  3. same hourly count >= 10 → 'limited'
  4. delete from public.account_profiles p where p.id = v_profile and p.source = 'link'
     (cascades the link and the taps); return 'removed'

purge_profile_links() returns integer   language sql volatile
  with l as (delete from public.profile_links where expires_at <= now() returning 1),
       t as (delete from public.profile_link_taps where created_at <= now() - interval '1 hour' returning 1)
  select ((select count(*) from l) + (select count(*) from t))::integer
```
A waiting ask whose link expired or was stopped stays as a waiting row (R22): the purge deletes only `profile_links`.

## Access control
| Resource | anonymous (friend link holder) | holder (own) | holder (other account's row) | admin | enforced by |
|----------|------|------|------|------|------|
| `account_profiles` rows of source `link` | save interests / delete, only through a live code hash | list, rename (filled only), New link, Stop link, Delete | nothing; every op answers `not_found` like a random id | owner via dashboard (accepted, U8) | RLS deny-all + no grants; `service_role` functions; server derives `p_user` from `getUser()` only |
| `profile_links` | existence check by hash | create/replace/delete through functions | nothing | dashboard | same |
| `profile_link_taps` | written by save; read by the count | never read | never | dashboard | same |

Rules:
- Holder functions take `p_user` from `getUser()` in the flow (never from the form) and every statement filters `user_id = p_user`. Another account's id gives `not_found` (R23, AT27).
- Friend functions take only the SHA-256 hex of the code; the code itself never reaches the database or a log. The flow refuses a malformed code (`isValidCode`) before hashing, with the same `gone` result as an unknown one.
- `anon` / `authenticated` have no table privileges and no execute on any new function (pgTAP, `auth:check`).

## Fixed values
| Value | Where | Must equal |
|---|---|---|
| Link lifetime 30 days | `FRIEND_LINK_DAYS` in `src/lib/core/profile-links.ts` | `interval '30 days'` in `create_profile_ask`, `renew_profile_link` |
| 10 saves + removals per hour | `FRIEND_LINK_TAPS_PER_HOUR` | `>= 10` in `save_profile_link`, `remove_profile_link` |
| 5 waiting asks | `WAITING_ASKS_MAX` | `>= 5` in `create_profile_ask` |
| 20 friends | existing `PROFILE_LIMITS.friend` | existing SQL |
| Code | `generateCode()` (12 chars of `[A-Za-z0-9]`, `src/lib/core/code.ts`), shape check `isValidCode` | hashed with `hashToken` (`src/lib/core/token.ts`, SHA-256 hex) |
| Link path | `friendLinkPath(code)` = `/f/${code}` | `src/app/f/[code]/` |
| Form fields, friend page | `FRIEND_LINK_FIELDS = { op: "op", code: "code", interest: "interest" }`; ops `"save"`, `"remove"` | |
| Form fields, link rows | `LINK_ROW_FIELDS = { op: "op", id: "id", name: "name" }`; ops `"new_link"`, `"stop_link"`, `"rename"`; ask form field `"name"` | |
| logEvent names | `profile_link_create_failed` (Ask, New link), `profile_link_save_failed` (friend save or remove), `profile_link_load_failed` (friend page check); holder Stop link and Rename failures reuse `profiles_save_failed` | `LogEvent` union |

## Server logic

### Core (T03), `src/lib/core/profiles.ts` (changes) and `src/lib/core/profile-links.ts` (new, client-safe: no `node:crypto`, no `core/token`, no `core/account*`)
In `profiles.ts`:
```ts
export type ProfileRow = { id: string; kind: ProfileKind; name: string; interests: PlacesChipId[]; link?: { valid: boolean } };
export type AskRow = { id: string; name: string; linkValid: boolean };
export function toProfileRow(raw: unknown): ProfileRow | null
  // source missing or "holder": today's behaviour, no `link` key.
  // source "link": kind must be "friend" and interests non-empty → row with link: { valid: raw.link_valid === true }.
  // any other source, or "link" with null/empty interests → null. Extra raw keys (timestamps) never copied.
export function toAskRow(raw: unknown): AskRow | null
  // source "link", kind "friend", interests null or [] , string id and name → { id, name, linkValid: raw.link_valid === true }; else null.
export type FriendItem = { type: "profile"; row: ProfileRow } | { type: "ask"; row: AskRow };
export function friendItems(friends: readonly ProfileRow[], asks: readonly AskRow[]): FriendItem[]  // one list, sortProfiles order
export const hasLinkRows = (profiles: readonly ProfileRow[], asks: readonly AskRow[]): boolean
  // asks.length > 0 || profiles.some((p) => p.link !== undefined)
export const askLine = (a: AskRow): string => `${a.name} · Waiting for their answers`;
profileLine(p): unchanged for rows without `link`; with `link`: `${name} · ${labels} · Filled in by them`.
```
`sortProfiles` keeps its order (lowercase `localeCompare(…, "en")`, then raw name, then id); extract the comparator so `friendItems` uses the same one.

In `profile-links.ts`:
```ts
export const FRIEND_LINK_DAYS = 30; export const FRIEND_LINK_TAPS_PER_HOUR = 10; export const WAITING_ASKS_MAX = 5;
export const friendLinkPath = (code: string): string => `/f/${code}`;
export const FRIEND_SHARE_TEXT = "What do you enjoy doing? Tap a few things so I can plan stuff we'll both like:";
export const FRIEND_LINK_FIELDS, LINK_ROW_FIELDS, ASK_NAME_FIELD = "name";
export function parseFriendPicks(values: unknown[]): PlacesChipId[] | "missing" | null  // = parseProfileInterests
export function untilText(iso: string, timeZone?: string): string
  // new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone }).format(new Date(iso)) → "2 January"
export const savedMessage = (iso: string, timeZone?: string): string =>
  `Thanks, your picks are saved. You can change them with this link until ${untilText(iso, timeZone)}.`;
export type AskState = { kind: "idle" } | { kind: "asked"; name: string; code: string } | { kind: "name_invalid" }
  | { kind: "name_taken" } | { kind: "limit" } | { kind: "waiting_limit" } | { kind: "failed" };
export type LinkRowState = { kind: "idle" } | { kind: "linked"; code: string } | { kind: "stopped" } | { kind: "renamed" }
  | { kind: "name_invalid" } | { kind: "name_taken" } | { kind: "not_found" } | { kind: "failed" };
export type FriendLinkState = { kind: "idle" } | { kind: "saved"; until: string } | { kind: "pick_one" } | { kind: "invalid" }
  | { kind: "limited" } | { kind: "removed" } | { kind: "gone" } | { kind: "failed" };
export const ASK_IDLE, LINK_ROW_IDLE, FRIEND_LINK_IDLE
```
`log-event.ts`: add the three `profile_link_*` names and one sentence to the header comment ("Friend links: never log codes, code hashes, names, interests, profile ids or auth user ids.").

### Holder data and flows (T04, T05)
`src/lib/db/profiles.ts` `listProfiles(userId)` becomes `db().rpc("list_account_profiles", { p_user: userId })` → `data` (throws `new Error("account_profiles")` on error).

`src/lib/flows/profiles.ts` `loadProfiles`: the `signed_in` view becomes `{ kind: "signed_in"; profiles: ProfileRow[]; asks: AskRow[] }` with `profiles = sortProfiles(raw.map(toProfileRow) non-null)` and `asks = friendItems([], raw.map(toAskRow) non-null).map(i => i.row)` (sorted). Everything else unchanged.

`src/lib/db/profile-links.ts` (`server-only`; every failure throws exactly `new Error("profile_links")`; never reads `error.message`; any unexpected return value throws):
- `askFriend(userId, p: { name; key; hash }): Promise<"created" | "limit" | "waiting_limit" | "duplicate">` → rpc `create_profile_ask`.
- `renewLink(userId, id, hash): Promise<"renewed" | "not_found">` → rpc `renew_profile_link`.
- `stopLink(userId, id): Promise<"stopped" | "not_found">` → rpc `stop_profile_link`.
- `renameLinkProfile(userId, id, p: { name; key }): Promise<"renamed" | "not_found" | "duplicate">` → rpc `rename_account_profile`.

`src/lib/flows/profile-links.ts` (no `server-only`, no db imports; same `check(auth)` pattern as `flows/profiles.ts`):
```ts
handleAskFriend(deps: { available; auth; newCode(): { code: string; hash: string }; ask: typeof askFriend; log }, input: { name: unknown })
  : Promise<AskState | { kind: "signed_out" }>
  1. !available || auth null → signed_out
  2. normaliseProfileName(input.name) not ok → name_invalid (no getUser, no DB, no log)
  3. getUser: throws/unreachable → log account_check_failed, failed; not a user or summariseAccount null → signed_out
  4. newCode(); ask(user.id, { name, key, hash }):
     created → { kind: "asked", name, code }; limit → limit; waiting_limit → waiting_limit; duplicate → name_taken
     throws → log profile_link_create_failed, failed
handleLinkRow(deps: { available; auth; newCode; renew; stop; rename; log }, input: { op: unknown; id: unknown; name: unknown })
  : Promise<LinkRowState | { kind: "signed_out" }>
  1. unavailable → signed_out
  2. op not one of new_link | stop_link | rename → failed (no getUser)
  3. op rename: normaliseProfileName invalid → name_invalid (no getUser)
  4. getUser as above
  5. id not z.uuid() → not_found (no DB)
  6. new_link: newCode(); renew → renewed → { kind: "linked", code }; not_found → not_found; throws → log profile_link_create_failed, failed
     stop_link: stop → stopped | not_found; throws → log profiles_save_failed, failed
     rename: rename → renamed | not_found | duplicate → name_taken; throws → log profiles_save_failed, failed
```

`src/app/account/profiles/link-actions.ts` (`"use server"`, exactly two exports):
- `askFriendAction(prev: AskState, formData)`: `handleAskFriend` with `newCode: () => { const code = generateCode(); return { code, hash: hashToken(code) }; }`, input `{ name: formData.get(ASK_NAME_FIELD) }`. `signed_out` → `redirect(PROFILES_PATH)`; `asked` → `refresh()`; return the state.
- `linkRowAction(prev: LinkRowState, formData)`: `handleLinkRow`, input from `LINK_ROW_FIELDS`. `signed_out` → redirect; `linked | stopped | renamed | not_found` → `refresh()`.
These post to `/account/profiles`, which the proxy already matches. The code travels only in the action response; it is never in a URL, title or history.

### Friend side (T08, T09)
`src/lib/db/friend-link.ts` (`server-only`; failures throw `new Error("profile_links")`):
- `checkProfileLink(hash): Promise<boolean>` → rpc `check_profile_link`.
- `saveProfileLink(hash, interests): Promise<{ outcome: "saved"; until: string } | { outcome: "limited" } | { outcome: "gone" }>` → rpc `save_profile_link`; `data` is an array of one row `{ outcome, valid_until }`; `saved` requires a string `valid_until`.
- `removeProfileLink(hash): Promise<"removed" | "limited" | "gone">` → rpc `remove_profile_link`.

`src/lib/flows/friend-link.ts` (no `server-only`, no db, no auth imports):
```ts
loadFriendLink(deps: { hash(code: string): string; check(hash: string): Promise<boolean>; log }, code: unknown)
  : Promise<{ kind: "open" } | { kind: "gone" } | { kind: "failed" }>
  not a string or !isValidCode → gone (no hash, no DB); check false → gone; throws → log profile_link_load_failed, failed
handleFriendLink(deps: { hash; save; remove; log }, input: { op: unknown; code: unknown; interests: unknown[] }): Promise<FriendLinkState>
  op "save":
    1. parseFriendPicks(interests): "missing" → pick_one; null → invalid      (before the code, no DB, no log)
    2. code not a string or !isValidCode → gone
    3. save(hash(code), picks): saved → { kind: "saved", until }; limited → limited; gone → gone
       throws → log profile_link_save_failed, failed
  op "remove":
    1. code malformed → gone
    2. remove(hash(code)): removed | limited | gone; throws → log profile_link_save_failed, failed
  any other op → failed
```
Every gone result is the same object shape `{ kind: "gone" }`, whatever the cause (R15).

`src/app/f/[code]/actions.ts` (`"use server"`, one export `friendLinkAction(prev: FriendLinkState, formData)`): wires `handleFriendLink` with `hash: hashToken`, the db functions and `logEvent`; reads only `FRIEND_LINK_FIELDS`. No `cookies()`, `headers()`, `redirect()` or `refresh()`.

`src/app/f/[code]/page.tsx`: static shell `<main>` + `<Suspense fallback="Loading…">`; the inner async component awaits `params`, calls `loadFriendLink({ hash: hashToken, check: checkProfileLink, log: logEvent }, code)` and renders `open` → `<FriendLinkForm code={code} />`, `gone` → `<LinkGone />`, `failed` → the load-failed paragraph. `export const metadata: Metadata = { robots: { index: false, follow: false } }` (the title stays the layout's "Swipe it out"). No `'use cache'`.

### Cleanup (T02)
`scripts/db-cleanup.mjs` calls `purge_profile_links` after `purge_plan_handoffs`, in its own always-run block like the others, and prints `Deleted ${n} expired friend link and hour-old link tap row(s).`

## Integrations
None. Nothing about links, names or friend picks goes to OpenAI, Google Places or analytics. Plan for friends still sends unnamed chip ids through the existing create path (unchanged).

## UI

### Friends & groups (T06, T07)
- `ProfilesView` and the page pass `asks`; `FriendsPlanner` still receives only `profiles` (waiting asks are never selectable, AT4).
- Friends section (in `profiles-list.tsx`), list mode only:
  - Under the heading, when `hasLinkRows(friends, asks)`: `<p className="text-body-sm text-ink-muted">When a friend changes their picks, your next plan uses them. Plans you've already made don't change.</p>`.
  - Rows from `friendItems(friends, asks)`, keyed by id. Holder rows: unchanged (Edit, Delete). Link rows (waiting asks and profiles with `link`): `<LinkRow>`. The delete confirmation is the existing one for every row type.
  - Empty text "No friends saved yet." only when both lists are empty.
  - Below: the existing "Add a friend" button (or editor), then `<AskFriend />`.
- `AskFriend` (`ask-friend.tsx`, client): closed → `SecondaryButton` "Ask a friend". Open → form: `TextInput id="ask-name" name="name" label="Who are you asking?" help="A first name or nickname is enough. They won't see it." maxLength={60} autoComplete="off" spellCheck={false}`, `PrimaryButton` "Get the link" ("Getting the link…" while pending), `SecondaryButton` "Cancel". Errors: name_invalid "Use 1 to 30 letters. No emails, links or phone numbers."; name_taken "You already have a friend called that."; limit "You can save up to 20 friends."; waiting_limit "You can have 5 friends waiting at a time."; failed "That didn't save. Try again." Asked → `<LinkSharePanel name code onDone>`; Done returns to closed and drops the code from state.
- `LinkSharePanel` (`link-share.tsx`, client): `<p tabIndex={-1} ref=… className="text-body text-ink">Send this link to {name}. It works for 30 days.</p>` (focused on mount), `<ShareControls code={code} path={friendLinkPath(code)} shareText={FRIEND_SHARE_TEXT} showStart={false} />`, `PrimaryButton` "Done".
- `ShareControls` gains two optional props: `path?: string` (default `/s/${code}`) and `shareText?: string` (default today's "Help me decide what we should do"). Session callers are unchanged.
- `LinkRow` (`link-row.tsx`, client) props `{ id; name; line: string; filled: boolean; linkValid: boolean; onDelete(): void }`. One `useActionState(linkRowAction)`, a ref guard.
  - waiting (`filled` false): line = `askLine`; buttons "New link", "Delete".
  - filled: line = `profileLine(row)` (ends "· Filled in by them"); buttons "Rename", then "Stop link" when `linkValid` else "New link", then "Delete". No way to edit interests.
  - New link / Stop link are one-button forms (hidden `op`, `id`). Linked → `LinkSharePanel` in the row until Done. Rename → inline form: `TextInput id={"rename-" + id} name="name" label="Name"`, "Save" / "Cancel", same name errors; renamed → closes.
  - not_found / failed → `role="alert"` "That didn't save. Try again."
  - Text buttons use the same classes as the list's Edit/Delete buttons.
- Hidden page: the existing `ProfilesList` generation key already remounts the list, which drops any shown code.

### Friend link page `/f/[code]` (T09)
- Layout: same `<main>`/column classes as `/s/[code]`; no nav, no account link, no session component except `ui.tsx` and `pick-tile.tsx`.
- Open: `ScreenHeader title="A friend wants to know what you enjoy"`; `<p>` consent text "Tap the things you like doing. The friend who sent this link will see your picks and use them to suggest plans. You don't need an account. You can change or remove your picks with this link while it works."; the 6 tiles (`group` labelled "Interests", none selected initially); hidden `op`, `code`, one hidden `interest` per selected tile; `PrimaryButton` "Save" ("Saving…"); a text button "Remove my answers".
- Remove confirmation (client state): "Remove your answers? Your friend's list will no longer include them, and this link will stop working." with `DangerButton` "Remove" (submits `op=remove`) and `SecondaryButton` "Cancel" (back to the form, nothing posted).
- Results: saved → only `<p role="status">{savedMessage(state.until)}</p>` (browser time zone); removed → "Your answers are removed."; gone → `<LinkGone />`; pick_one → "Pick at least one."; limited → "Too many tries. Try again later."; invalid / failed → "That didn't save. Try again." (alerts under the tiles, form stays).
- `LinkGone` (`link-gone.tsx`, no directive): `<p className="text-body text-ink">This link doesn't work any more. Ask your friend for a new one.</p>` and nothing else. Used by the page and the form.
- Load failed: `<p role="alert" className="text-body text-ink">This page didn't load. Try again in a moment.</p>`.

## Privacy enforcement
1. **No personal data:** the friend gives only chip ids; the page asks for no name or contact; the holder-typed name is never sent to `/f/…` (the page and action never read `account_profiles.name`). Scans: the friend route never reads the name (no `name` select; functions return no name).
2. **Swipes:** untouched.
3. **Results timing:** untouched; no session references a profile or link (scans).
4. **Unguessable links:** `generateCode()` (~71 bits), stored only as SHA-256 hex; every failure is `{ kind: "gone" }` / `<LinkGone />` (flow tests, pgTAP).
5. **Retention:** link hashes deleted on New link / Stop link / Remove / Delete at once (pgTAP) and by `purge_profile_links` once expired; taps after an hour (pgTAP, cleanup test).
6. **Server-only:** RLS on, no policies, no grants; functions `service_role` only (pgTAP, `auth:check`). `/f/…` never calls `cookies()`/`headers()`, never imports `src/lib/auth`, `@/lib/session-view`, `@/lib/participant`, session actions or the shell (scan). The proxy matcher stays exactly the four account paths.
7. **Analytics:** `maskAnalyticsUrl` rewrites `/f/<code>` to `/f/[code]` (unit test). No custom events.
- Logging: only the fixed names; no `console.*`, `.message` or error objects in any link file (scan); flow tests assert log arrays and that no code, hash, name or chip id reaches them.
- `next.config.ts`: `/f/:code` and `/f/:code/:path*` get `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`, `Referrer-Policy: same-origin` and `X-Robots-Tag: noindex, nofollow`.

## Ops & config
- **No** new dependency, env var, hosted service, dashboard step or scheduled job (the existing daily cleanup gains one function call).
- **Deploy order:** `npx supabase db push` (before merge: the daily cleanup on `main` will call `purge_profile_links`, and the page calls `list_account_profiles`) → `npm run auth:check` against hosted (the new friend-link checks) → merge.
- Tell password testers in person that the owner can also see profiles their friends fill in through a link (extends group-profiles U8).

## Decisions & risks
- **D1 One table for all friend rows** (`source` + nullable `interests`), because name uniqueness and the 20-friend limit across friends and waiting asks then come free from the existing index and count; a separate asks table would need both checks duplicated across two tables.
- **D2 Link rows are not edited through `update_account_profile`.** It answers `not_found` for `source = 'link'`; rename has its own function that changes only the name. Proves "the holder can't change the interests" in the database, not just the UI (AT5).
- **D3 The list comes from one SQL function** returning `link_valid` computed with the database clock, so no expiry timestamp ever reaches the app or the browser (R9, AT8).
- **D4 A new link resets the hourly limit** (taps are deleted in `renew_profile_link`), because R13 limits "a link"; a holder replacing a link after the friend hit the limit gets a working one.
- **D5 Interests are checked before the code** on a friend save, so "Pick at least one." never depends on whether the code is live (no oracle), and a bad post never touches the database.
- **D6 One Server Action on the friend page** (`op` = save/remove), so one action state drives the screen; it never sets cookies, redirects or refreshes.
- **D7 Saved-until date is formatted in the browser's time zone** (en-GB "2 January"), from the ISO `valid_until` the action returns.
- **D8 After a save, the page shows only the thanks line;** the friend reopens the link to change again (the spec defines no other control).
- **D9 Dead links render with status 200**, the same as every other outcome of the page (Suspense streaming fixes the status before the check runs); R15 requires sameness, not a 404.
- **D10 The holder-side link panels reuse `ShareControls`** with two new optional props rather than a copy, so copy/share behaviour stays one component; session callers don't change.
- **Risk: removal is rate-limited** as R13 says (10 saves and removals per hour), so a friend who saved 10 times in an hour must wait to remove. See question 1.
- **Risk:** the Next RSC payload of `/f/<code>` contains the code (it's the route param), so responses for different dead codes differ in those bytes only; that's the "framework noise" AT18 allows.

## Acceptance test mapping
| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T01, T05, T06, T07 | DB + unit + source + manual | pgTAP `profile_links.test.sql` (create ask, hash stored); `flows/profile-links.test.ts` "AT1 ask returns the code once"; `profile-links-ui.test.ts`; manual M1 |
| AT2 | T01, T05 | DB + unit | pgTAP duplicate against friend and waiting ask, bad names; `flows/profile-links.test.ts` "AT2 names" |
| AT3 | T01, T05, T06 | DB + unit + source | pgTAP waiting_limit / limit; flow mapping; copy test |
| AT4 | T03, T04, T07 | unit + source | `core/profiles.test.ts` toAskRow; `flows/profiles.test.ts` "AT4 asks apart"; `profile-links-ui.test.ts` "planner gets profiles only"; manual M6 |
| AT5 | T01, T03, T07 | DB + unit + source | pgTAP update on link row → not_found, interests unchanged; `core/profiles.test.ts` filled line; UI source test (no Edit for link rows); manual M1 |
| AT6 | T01, T02 | DB + manual | pgTAP renew replaces hash, old hash `check` false, stop deletes; manual M4 |
| AT7 | T01, T02 | DB + manual | pgTAP delete profile → link gone, `check` false; manual M4 |
| AT8 | T03, T04 | unit + manual | `core/profiles.test.ts` and `flows/profiles.test.ts` exact row shapes (no timestamps); manual M8 |
| AT9 | T03, T07 | unit + source + manual | `hasLinkRows`; copy test; manual M1 |
| AT10 | T09, T10 | source + config + manual | `friend-link-page.test.ts`; `friend-link-privacy.test.ts` (headers, robots, no `cookies(`); manual M2 |
| AT11 | T02, T03, T08 | DB + unit + manual | pgTAP save on waiting row; `untilText`; flow; manual M3 |
| AT12 | T02, T09 | DB + source + manual | pgTAP replace; form source test (empty initial set); manual M3 |
| AT13 | T03, T08 | unit | `parseFriendPicks`; `flows/friend-link.test.ts` "AT13" |
| AT14 | T02, T08 | DB + unit | pgTAP 10 saves ok, 11th limited, aged taps → ok; flow maps limited |
| AT15 | T02, T08, T09 | DB + unit + manual | pgTAP remove; flow; manual M3 (Cancel) |
| AT16 | T02 | DB | pgTAP remove on waiting ask |
| AT17 | T02 | DB | pgTAP expiry −1 min open / +1 min gone and save gone |
| AT18 | T02, T08, T09 | DB + unit + manual | pgTAP gone for stopped/replaced/deleted account; flow equality; manual M5 (curl) |
| AT19 | T10 | scan + manual | `accounts-separation.test.ts` friend-route scans; manual M2 |
| AT20 | T03 | unit + manual | `core/friends-plan.test.ts` "AT20 sets snapshot at Next"; existing mix-in erase tests; manual M6 |
| AT21 | T03 | unit + manual | `core/friends-plan.test.ts` "AT21"; manual M6 |
| AT22 | T10 | unit (existing) | `src/app/s/[code]/views/plan-swap-ui.test.ts` "AT20: no promise words" stays green (T10 re-runs it) |
| AT23 | T03, T05, T08, T10 | unit + scan + manual | flow log assertions; mask test; link-file log scan; manual M7 |
| AT24 | T01, T02 | DB | pgTAP hash only, renew/stop delete it, purge expired, waiting row stays |
| AT25 | T02 | DB + unit | pgTAP purge taps; `cleanup-script.test.ts` |
| AT26 | T02, T11 | DB + auth:check | pgTAP `delete from auth.users` cascade, other account untouched; `auth:check` "friend links go with the account" |
| AT27 | T01, T05 | DB + unit | pgTAP other account's id → not_found, row unchanged; flow equality |
| AT28 | T01, T02, T10 | DB + scan | pgTAP privileges; separation scans |
| AT29 | T07 | source + manual | `profile-links-ui.test.ts` AskFriend only in list mode; manual M1 |

### Manual checks (for the PR; run locally with `npm run dev` and local Supabase)
- **M1 (AT1, AT5, AT9, AT29)** Sign in, open Friends & groups. 1) Tap "Ask a friend", type "Sam", tap "Get the link": the link `http://localhost:3000/f/<12 chars>` shows with Copy link (and Share on a phone); the address bar and tab title are unchanged; the list shows "Sam · Waiting for their answers" and the line "When a friend changes their picks…" appears under Friends. 2) Reload: the row stays, no link shows. 3) Tap "Plan for friends": no "Ask a friend" button while selecting or in the setup. 4) After M3 step 2, the row reads "Sam · Eat, Games · Filled in by them" with Rename, Stop link, Delete and no Edit.
- **M2 (AT10, AT19)** `curl -si http://localhost:3000/f/<valid code>`: no `Set-Cookie`; `Cache-Control: private, no-cache, no-store…`; `X-Robots-Tag: noindex, nofollow`; HTML has `<meta name="robots" content="noindex, nofollow"/>`. In a browser signed in and holding a session cookie, open and save on the link: DevTools shows no `Cookie` header containing `acct` or `p_` on the `/f/…` requests, and no session appears in `sessions`.
- **M3 (AT11, AT12, AT15)** In a private window open the link: heading, consent text, 6 tiles none selected, Save, Remove my answers, no name, no nav. 1) Save with none: "Pick at least one." 2) Pick Eat and Games, Save: thanks line with the date 30 days after the link was made. 3) Reopen: none selected; pick Parks, Save; holder's row reads "Sam · Parks · Filled in by them". 4) Remove my answers → Cancel: nothing changes. 5) Remove → Remove: "Your answers are removed."; holder's list no longer has Sam; reopening the link shows the doesn't-work screen.
- **M4 (AT6, AT7)** For a filled row with a valid link: New link isn't offered; Stop link → the old link shows the doesn't-work screen and the row offers New link; New link → a new link shows; the stopped one still doesn't work. Delete the row → its link shows the doesn't-work screen.
- **M5 (AT18)** `curl -s -D- -o a.html` for a random 12-char code, a 3-char code, a stopped, a replaced and a deleted-account code: same status and headers; bodies differ only in the code string inside the RSC payload.
- **M6 (AT4, AT20, AT21)** With waiting ask "Sam2" and filled "Sam": Plan for friends shows Sam, not Sam2. Select Sam, Next; in another window change Sam's picks to Parks; finish the setup: the session's picks screen counts one extra person; in psql `select mix_in from sessions where code = '…'` shows the old picks. A new Plan for friends with Sam gets `["parks"]`.
- **M7 (AT23)** During M1 to M5, the `npm run dev` terminal shows no code, name or chip id (only `[preferences] profile_link_*` lines when forced); the holder's browser history has no `/f/` entry or code; in a production preview with Analytics, the page view reads `/f/[code]`.
- **M8 (AT8)** After the friend saved three times, the Friends & groups response (DevTools, the RSC payload) contains no time, date or count for Sam's row.

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Schema: link rows, links, taps and holder functions | sonnet | none | A | todo |
| T02 | Schema: friend functions, purge and cleanup | sonnet | T01 | B | todo |
| T03 | Core: link rows, friend-link rules and log names | sonnet | none | A | todo |
| T04 | Holder list returns waiting asks | sonnet | T01, T03 | B | todo |
| T05 | Holder link flows, data layer and actions | sonnet | T01, T03 | C | todo |
| T06 | Ask a friend and the link panel | sonnet | T05 | D | todo |
| T07 | Link rows on Friends & groups | sonnet | T04, T06 | E | todo |
| T08 | Friend link flows and data layer | sonnet | T02, T03, T05 | D | todo |
| T09 | Friend link page | sonnet | T08 | E | todo |
| T10 | Privacy wiring and separation scans | sonnet | T07, T09 | F | todo |
| T11 | auth:check and CLAUDE.md | sonnet | T10 | G | todo |

Parallel notes: in one checkout run them in ID order. With separate worktrees, T01 ∥ T03; T02 ∥ T04 (T02 alone regenerates `database.types.ts`); T06 ∥ T08 (different files; T08 edits `accounts-separation.test.ts`, which T05 also edits, so T08 strictly after T05); T07 ∥ T09. T10 and T11 last.

## Questions for the user
1. R13 counts removals in the 10-per-hour limit, so a friend who saved 10 times in an hour can't remove their answers until the hour passes. Options: (a) removal is never limited (one-line spec tweak to R13; removal ends the link, so it can't be repeated anyway) [recommended]; (b) keep R13 as written.
