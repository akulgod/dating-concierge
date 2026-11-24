# My interests: implementation plan

Spec: ./spec.md (`Status: approved`)
Status: building <!-- draft → approved (user only) → building → done -->

## Base
On `main` after accounts (PR #26 merged). Builds on, unchanged unless a task says so:
- `authPort()` / `AuthPort.getUser()` (`src/lib/auth/server.ts`), `accountEnv()` (`src/lib/auth/env.ts`), `PROXY_CHECK_HEADER`, `summariseAccount`, `UserCheck` (`src/lib/core/account.ts`).
- `loadAccount` / `handleDeleteAccount` (`src/lib/flows/account.ts`) as the pattern for the new flows, and `src/lib/flows/account.test.ts` for the fakes and console-spy pattern.
- `src/proxy.ts` (token refresh plus `x-acct-check`), `next.config.ts` (`/account/:path*` already sends `private, no-store`).
- `db()` (`src/lib/db/client.ts`), `src/lib/db/accounts.ts` (already excluded from the separation scans).
- Views `UnavailableView`, `UnreachableView`, `SignedOutView`, `ReloadOnRestore` (`src/app/account/views/`), `guardSubmit` (`src/lib/core/account-client.ts`), `PickTile` (`src/app/s/[code]/views/pick-tile.tsx`), `PrimaryButton`, `PrimaryLink`, `ScreenHeader` (`src/app/s/[code]/views/ui.tsx`).
- `PLACES_CHIP_IDS` / `PlacesChipId` (`src/lib/core/places.ts`) and the places tile list `PLACES_CHIPS_UI` in `src/app/s/[code]/views/picks-form.tsx` (labels and emoji).
- Scans: `src/app/accounts-separation.test.ts`, `src/app/accounts-privacy.test.ts`, `src/app/client-handlers.test.ts`, `src/app/account/account-copy.test.ts`, `src/app/account/account-routes.test.ts`.
- `scripts/auth-check.mjs` (hosted proof of Supabase-level rules).

## Design summary
A new table `account_interests` holds one row per account: `user_id` (primary key, `references auth.users(id) on delete cascade`) and `interests text[]` (1 to 6 short ids, no duplicates). Clearing deletes the row. Writes go through one function, `set_account_interests(p_user, p_interests)`, which deletes on an empty array and otherwise upserts, so every save is one atomic statement and the last save wins. RLS is on with no policies or grants, and only `service_role` can execute the function.

The screen is `/account/interests`. `src/proxy.ts` gets a second exact matcher entry, `"/account/interests"`, so the page load and its Server Action POST get the same treatment as `/account`: the proxy refreshes tokens and sets `x-acct-check`. The page calls `getUser()` only when the header is `ok`, so tokens never refresh during render. The Save action calls `getUser()` itself (as `deleteAccount` does; cookie writes are allowed in actions).

The pure rules are in `src/lib/core/interests.ts`: the id list (the 6 places chip ids), input parsing, filtering of stored values, and the notice. The DI flows `loadInterests` and `handleSaveInterests` are in `src/lib/flows/interests.ts`. The data functions go in `src/lib/db/accounts.ts`, and the server loader in `src/lib/auth/interests.ts`. Session code can't import any of these, and the separation scans enforce it. The UI reuses `PickTile` and the existing account views. The account page gets a "My interests" link.

## Data model

### Migration (T01): `my_interests`
Created with `npx supabase migration new my_interests`.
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
- At most one record per account: `user_id` is the primary key (R18, AT21).
- Deleted with the account in the same statement as `auth.admin.deleteUser` (cascade, R19). If the account is deleted between a save's `getUser()` and its write, the insert fails with an FK violation (23503), nothing is stored, and the save shows "Couldn't save." (AT10 race).
- The daily cleanup (`scripts/db-cleanup.mjs`) is unchanged and never touches the table (R20).
- `src/lib/database.types.ts` is regenerated (`npm run db:types`).
- **Existing pgTAP changes** (`supabase/tests/accounts.test.sql`, T01). Two checks assumed no account-owned table yet, so they're narrowed, not dropped:
  - `no public FK to auth.users` becomes `only account_interests references auth.users`: the same count with `and c.conrelid <> 'public.account_interests'::regclass`, still expecting 0.
  - `no account columns in public` gets `and not (table_name = 'account_interests' and column_name = 'user_id')`, still expecting 0.

## Access control
| Resource | anonymous / signed out | holder (own) | another holder | owner | enforced by |
|----------|------------------------|--------------|----------------|-------|-------------|
| `GET /account/interests` | signed-out view (preview: unavailable view) | own saved ids | impossible: the row is read by `getUser().id` only | dashboard | `loadInterests`: proxy check `ok` → `getUser()` → `readAccountInterests(user.id)` |
| Server Action `saveInterests` | stores nothing → redirect to `/account/interests` (signed-out view) | replaces own set | impossible: no id input; `user_id = getUser().id` | n/a | `handleSaveInterests` |
| `public.account_interests` | denied | denied (via PostgREST) | denied | `service_role` (server) | RLS on, no policies, grants revoked |
| `set_account_interests`, `interest_ids_ok` | denied | denied | denied | `service_role` | execute revoked from `public`, `anon`, `authenticated` |

Rules, exactly:
- Read: `select interests from account_interests where user_id = <getUser().data.user.id>` (`maybeSingle`).
- Write: `set_account_interests(<getUser().data.user.id>, <parseInterests(formData.getAll("interest"))>)`.
- Nothing in the request (form fields, other args) supplies a user id. The action reads only `formData.getAll("interest")` (R4, AT11).

## Fixed values (`src/lib/core/interests.ts`, T02)
| Name | Value | Spec |
|------|-------|------|
| `INTEREST_IDS` | `PLACES_CHIP_IDS` (`["eat","drinks","coffee","games","parks","museums"]`) | R7, D2 |
| `InterestId` | `PlacesChipId` | |
| `INTEREST_MAX` | `6` | R9, R11 |
| `INTEREST_FIELD` | `"interest"` (the form field name, one per selected tile) | |
| `INTERESTS_PATH` | `"/account/interests"` | D5 |
| `INTERESTS_IDLE` | `{ kind: "idle" }` | |

New `LogEvent` names: `interests_load_failed`, `interests_save_failed` (R22).

## Core rules (pure, client-safe: no Node imports) (T02)
```ts
export type InterestsSaveState = { kind: "idle" } | { kind: "saved"; selected: InterestId[] } | { kind: "cleared" } | { kind: "failed" };
export const InterestsInputSchema; // z.array(z.enum(INTEREST_IDS)).max(INTEREST_MAX).refine(no duplicates)
export function parseInterests(input: unknown): InterestId[] | null;
export function visibleInterests(stored: unknown): InterestId[];
export function saveNotice(state: InterestsSaveState, dismissed: InterestsSaveState): "saved" | "cleared" | "failed" | null;
```
- `parseInterests`: `InterestsInputSchema.safeParse(input)`. On failure → `null`. On success → `INTEREST_IDS.filter((id) => data.includes(id))`, so the order is canonical. `null` for: not an array, more than 6 items, a duplicate, any item that isn't exactly one of the 6 ids (a classic category such as `food-drink`, an unknown value, an over-long string, a non-string or `File`). `[]` is valid (R9, R10).
- `visibleInterests(stored)`: if `Array.isArray(stored)` → `INTEREST_IDS.filter((id) => stored.includes(id))`, otherwise `[]`. Retired or unknown values are dropped and duplicates collapse (R14).
- `saveNotice(state, dismissed)`: `null` if `state === dismissed` (identity) or `state.kind === "idle"`; otherwise `state.kind`. The form sets `dismissed = state` on every tile toggle, so "Saved." never stays on screen next to an unsaved selection (R13).

## Server logic

### Flows (T04), `src/lib/flows/interests.ts` (DI; no `server-only`, no db imports)
```ts
export type InterestsView = { kind: "unavailable" } | { kind: "unreachable" } | { kind: "load_failed" } | { kind: "signed_out" } | { kind: "signed_in"; selected: InterestId[] };
export async function loadInterests(deps: {
  available: boolean;
  auth: Pick<AuthPort, "getUser"> | null;
  proxyCheck: string | null;
  read(userId: string): Promise<unknown>; // the stored `interests` value, or null when there is no row; throws on storage error
  log(e: LogEvent): void;
}): Promise<InterestsView>;
export type InterestsSaveResult = { kind: "saved"; selected: InterestId[] } | { kind: "cleared" } | { kind: "failed" } | { kind: "signed_out" };
export async function handleSaveInterests(deps: {
  available: boolean;
  auth: Pick<AuthPort, "getUser"> | null;
  write(userId: string, ids: readonly InterestId[]): Promise<void>; // throws on storage error
  log(e: LogEvent): void;
}, input: unknown): Promise<InterestsSaveResult>;
```
`loadInterests`:
1. `!available` or `auth === null` → `unavailable` (nothing called, R2 preview, AT8).
2. `proxyCheck !== "ok"` → log `account_check_failed` → `unreachable`, with **no `getUser()` call**: the page never refreshes tokens (R5, D5).
3. `r = await auth.getUser()` (a throw → `unreachable`). `unreachable` → log `account_check_failed` → `unreachable`.
4. `none`, or a `user` for which `summariseAccount(r.user)` is `null` → `signed_out` (the same rule as `loadAccount`).
5. `raw = await read(r.user.id)`. A throw → log `interests_load_failed` → `{ kind: "load_failed" }` (decision P4, user 2026-11-24).
6. → `{ kind: "signed_in", selected: visibleInterests(raw) }`.

`handleSaveInterests`:
1. `!available` or `auth === null` → `signed_out` (nothing called).
2. `ids = parseInterests(input)`. `null` → `failed`, with nothing called and nothing logged (tampered input, R11).
3. `r = await auth.getUser()` (a throw → `unreachable`). `unreachable` → log `account_check_failed` → `failed` (nothing written, R12). `none`, or a `user` with a null `summariseAccount` → `signed_out` (nothing written, R3).
4. `await write(r.user.id, ids)`. A throw → log `interests_save_failed` → `failed` (R12).
5. `ids.length === 0` → `{ kind: "cleared" }`, else `{ kind: "saved", selected: ids }`. Always a fresh object.

Neither flow logs, throws with or returns the user id or the selection, except the holder's own `selected`.

### Data layer (T05), added to `src/lib/db/accounts.ts` (`server-only`)
- `readAccountInterests(userId: string): Promise<unknown>`: `const { data, error } = await db().from("account_interests").select("interests").eq("user_id", userId).maybeSingle()`. An `error` → `throw new Error("account_interests")` (fixed text). Returns `data?.interests ?? null`.
- `writeAccountInterests(userId: string, ids: readonly string[]): Promise<void>`: `db().rpc("set_account_interests", { p_user: userId, p_interests: [...ids] })`. An `error` → `throw new Error("account_interests")`.

### Loader (T05), `src/lib/auth/interests.ts` (`server-only`)
```ts
export async function loadInterestsView(): Promise<InterestsView>
// = loadInterests({ available: accountEnv().available, auth: await authPort(),
//     proxyCheck: (await headers()).get(PROXY_CHECK_HEADER), read: readAccountInterests, log: logEvent })
```
It lives in `src/lib/auth/` because session code is already forbidden to import `@/lib/auth`.

### Server Action (T05), `src/app/account/interests/actions.ts` (`"use server"`, one export)
```ts
export async function saveInterests(_prev: InterestsSaveState, formData: FormData): Promise<InterestsSaveState>
```
- `input = formData instanceof FormData ? formData.getAll(INTEREST_FIELD) : null` (a non-FormData call fails validation, AT13).
- `r = await handleSaveInterests({ available: accountEnv().available, auth: await authPort(), write: writeAccountInterests, log: logEvent }, input)`.
- `r.kind === "signed_out"` → `redirect(INTERESTS_PATH)`, outside any try. The page then renders the signed-out view (or the unavailable view on preview) (R3, AT9, AT10).
- Otherwise `return r`.
- No `console.`, no `try`, and no other `formData.get`.

### Proxy (T03), `src/proxy.ts`
- `export const config = { matcher: ["/account", "/account/interests"] };`. Both are exact paths, with no `:path*`, so the Google start and callback handlers stay outside it.
- Nothing else changes. The page load and the Save POST both get the refresh, the `x-acct-check` header, and the one-shot notice expiry on a non-prefetch GET (harmless here: the notice is only ever set before a redirect to `/account`).
- `next.config.ts` needs no change: `/account/:path*` already sends `private, no-cache, no-store, max-age=0, must-revalidate` and `Referrer-Policy: same-origin` (R15).

## Integrations
None. Interests are never sent to OpenAI, Google Places, analytics or anyone else (R22). No session code can import the modules that read them (T03 scans).

## UI (T06, T07)
Mobile-first, the account page's `max-w-sm` column, tokens only, existing components.
- **`src/app/account/interests/page.tsx`**: the same static shell as `src/app/account/page.tsx` (main, `max-w-sm` column, `<Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}>`). `export const metadata = { title: "My interests · Swipe it out" }`. The async `InterestsScreen` awaits `loadInterestsView()` and switches:
  - `unavailable` → `<UnavailableView />`;
  - `unreachable` → `<UnreachableView retryHref={INTERESTS_PATH} />`;
  - `load_failed` → `<InterestsLoadFailedView />`;
  - `signed_out` → `<SignedOutView googleFailed={false} />`;
  - `signed_in` → `<InterestsView saved={v.selected} />`.

  No `'use cache'`.
- **`src/app/account/views/unreachable.tsx`**: gains an optional prop `retryHref: "/account" | "/account/interests"` with the default `"/account"`. The link becomes `href={retryHref}`. The copy is unchanged.
- **`src/app/account/interests/load-failed.tsx`** (Server Component, no `on*` props; P4): `export function InterestsLoadFailedView()` renders `<ScreenHeader title="My interests" />`, `<p role="alert" className="text-body text-ink">{"Couldn't load your interests right now. Please try again."}</p>`, `<PrimaryLink href="/account/interests" prefetch={false}>Try again</PrimaryLink>` (re-runs the page, so the read is retried), and `<Link href="/account" prefetch={false} className="text-body-sm text-ink-muted underline underline-offset-4">Back to your account</Link>`. No tiles, no form; reads and writes no cookie.
- **`src/app/account/interests/interests-view.tsx`** (Server Component): `<ReloadOnRestore />` (Back after sign-out reloads, R15); `<ScreenHeader title="My interests" subtitle="Tap what you're into. We'll use it for quick plans later." />`; `<InterestsForm saved={saved} />`; then `<Link href="/account" prefetch={false} className="text-body-sm text-ink-muted underline underline-offset-4">Back to your account</Link>`.
- **`src/app/account/interests/interests-form.tsx`** (`"use client"`):
  - `const TILES = [{ id: "eat", emoji: "🍜", label: "Eat" }, { id: "drinks", emoji: "🍸", label: "Drinks" }, { id: "coffee", emoji: "☕", label: "Coffee" }, { id: "games", emoji: "🎳", label: "Games" }, { id: "parks", emoji: "🌳", label: "Parks" }, { id: "museums", emoji: "🖼️", label: "Museums" }] as const`, typed `readonly { id: InterestId; emoji: string; label: string }[]`, written exactly in the `id: "…", emoji: "…", label: "…"` form so the parity test can match picks-form.
  - State: `selected` (`Set<InterestId>`, initialised from `saved`) and `dismissed` (`InterestsSaveState`, initialised to `INTERESTS_IDLE`).
  - `useActionState(saveAndSync, INTERESTS_IDLE)`, where `saveAndSync = async (prev, fd) => { const r = await saveInterests(prev, fd); if (r.kind === "saved") setSelected(new Set(r.selected)); if (r.kind === "cleared") setSelected(new Set()); return r; }`. After a reply the screen shows exactly what's stored (R13).
  - Double-submit guard: `busy = useRef(false)`, `useEffect(() => { if (!pending) busy.current = false; }, [pending])`, `guard = (e) => guardSubmit(busy, e)`, `<form action={formAction} onSubmit={guard} className="flex w-full flex-col gap-6">` (the `password-form.tsx` pattern).
  - `<div role="group" aria-label="Interests" className="grid grid-cols-2 gap-3 sm:grid-cols-3">` with one `<PickTile key emoji label selected={selected.has(id)} disabled={pending} onToggle={() => toggle(id)} />` per tile. `PickTile` gives `aria-pressed` and keyboard toggling (it's a `<button>`, R6). `toggle(id)` does `setDismissed(state)` and flips `id`.
  - For each selected tile in `TILES` order: `<input type="hidden" name={INTEREST_FIELD} value={id} />`.
  - `<PrimaryButton type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</PrimaryButton>`, always enabled when idle (0–6 allowed, A4).
  - `const notice = saveNotice(state, dismissed)`. A live region that's always rendered: `<p role="status" aria-live="polite" className="text-body-sm text-ink-muted">{notice === "saved" ? "Saved." : notice === "cleared" ? "Interests cleared." : ""}</p>`, and `{notice === "failed" && <p role="alert" className="text-body-sm text-danger">Couldn't save. Please try again.</p>}`. On failure the selection is left as it was (R12).
  - No text input of any kind (R6).
- **`src/app/account/views/signed-in.tsx`** (T07): inside `AccountActions`' children, after the notes paragraphs: `<PrimaryLink href={INTERESTS_PATH} prefetch={false}>My interests</PrimaryLink>` (R1).

States: loading (the Suspense fallback), unavailable, couldn't check the sign-in (existing account copy, retry to `/account/interests`), couldn't load the interests (new copy, retry to `/account/interests`), signed out, and signed in with a pending state while saving. Inside the screen, the notice shows saved, cleared or failed.

## Privacy enforcement
1. **No personal data:** only ids from a fixed 6-item list, validated by `parseInterests` and shape-checked in SQL (`interest_ids_ok`). There's no free-text path (no input on screen; a source test enforces it). The table has only `user_id` and `interests` (pgTAP AT21).
2–4. **Sessions untouched:** session code can't import `@/lib/auth`, `@/lib/core/interests`, `flows/interests`, the db functions, the table or function names, or the path (T03 scans). Nothing session-side changes.
5. **Retention:** the row lives until the holder clears it (row deleted) or deletes the account (cascade). The cleanup script never names the table (T03 scan, pgTAP AT23).
6. **Server-only:** RLS deny-all, no grants, execute revoked (pgTAP, `auth:check`). The client form imports only the Server Action, `core/interests`, `core/account-client` and UI (the existing `accounts-privacy` scan).
7. **Analytics:** the path `/account/interests` carries no ids. No query strings, no custom events (source tests). Logs use only fixed `LogEvent` names, and the flow tests spy on `console` and assert that no user id or selection appears.

## Ops & config
- No new dependency, env var, hosted service or scheduled job.
- One migration, so the **deploy order** is:
  1. `npx supabase db push` against the hosted project (creates `account_interests`, `interest_ids_ok`, `set_account_interests`). It must land before merge: Vercel deploys on merge, and the new page reads the table (without it, My interests shows the couldn't-load view and saves fail).
  2. `npm run auth:check` against hosted (env vars in the shell): proves AT22 (cascade on the real Auth delete) and AT24 (the data API denies the table and function) on the hosted project.
  3. Merge.
- No dashboard step: the Before User Created hook, providers and keys are unchanged.

## Decisions & risks
- **P1 (D5, the proxy):** add the exact path `/account/interests` to the matcher rather than `/account/:path*`. A wildcard would also run the proxy for `/account/google` and its callback, which manage their own cookies (accounts plan). Every new account sub-screen must be added to the matcher by name, and the separation test pins the list.
- **P2 (sign-in check on save):** the action calls `getUser()` directly, as `deleteAccount` does, rather than trusting the forwarded `x-acct-check` header. Actions may write cookies, so a refresh there is safe, and R3 requires a fresh check. The page, by contrast, checks the header first and never refreshes tokens.
- **P3 (signed out on save):** the action redirects to `/account/interests` and the page renders the existing signed-out view. That's the same mechanism as `deleteAccount` → `/account`. A sign-in from that view lands on `/account` (the existing password and Google flows redirect there), and the holder taps My interests again. Accepted: no change to the sign-in flows.
- **P4 (interests can't be read; user decision 2026-11-24, option b):** if Supabase Auth is fine but the read fails, the flow returns `load_failed` and the page shows the new view "Couldn't load your interests right now. Please try again." with Try again linking to `/account/interests`, and logs `interests_load_failed`. When Supabase Auth itself can't be reached, the existing account copy still shows (R5).
- **P5 (validation layers):** the server checks against the current list. SQL pins only the shape (1–6 distinct lowercase ids), so retiring an option (R14) needs no migration or data rewrite. The retired value is hidden on read and dropped on the next save.
- **P6 (clear = delete):** one function handles both clear and replace, so a save is a single atomic statement. Concurrent saves from two devices serialise on the primary key, and the last one wins (R13). No rate limit (A7).
- **P7 (pending copy):** "Saving…" while saving (not in the spec's proposed copy; same pattern as "Deleting…").
- **P8 (notice cookie):** the proxy may now expire `acct_notice` on a `/account/interests` GET. Harmless: every notice is set right before a redirect to `/account`, which shows and clears it first.
- **Risk:** `PickTile` lives under `src/app/s/[code]/views/`. Importing it from the account area is the existing pattern (`ui.tsx`, `text-field.tsx`) and needs no change to the session code.

## Acceptance test mapping
| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T06, T07 | unit (source) + manual | `src/app/account/interests/interests-copy.test.ts` "AT1: six tiles match the picks screen", "AT1/R6: no text input"; `src/app/account/account-copy.test.ts` "AT1/R1: My interests link"; manual M1 |
| AT2 | T04, T01 | unit + DB + manual | `src/lib/flows/interests.test.ts` "AT2: saved set reloads"; `supabase/tests/account_interests.test.sql` "set stores the set"; manual M2 |
| AT3 | T04, T01 | unit + DB | flows "AT3: replace"; pgTAP "a second set replaces the first" |
| AT4 | T02, T04, T01 | unit + DB | core "AT4: one and all six"; pgTAP "one id" / "six ids" |
| AT5 | T04, T01 | unit + DB + manual | flows "AT5: clear"; pgTAP "empty array deletes the row"; manual M3 |
| AT6 | T06 | unit (source) + manual | interests-copy "AT6: tiles are PickTile buttons"; manual M4 |
| AT7 | T04 | unit + manual | flows "AT7: signed out"; manual M5 |
| AT8 | T04 | unit + manual | flows "AT8: unavailable calls nothing"; manual M6 (preview) |
| AT9 | T04, T05 | unit + source + manual | flows "AT9/AT10: ended sign-in stores nothing"; `src/app/account/interests/interests-routes.test.ts` "signed out redirects to the screen"; manual M7 |
| AT10 | T04, T01 | unit + DB + manual | flows (same); pgTAP "write for a deleted user fails"; manual M8 |
| AT11 | T04, T05 | unit + source | flows "AT11: user id only from the sign-in"; interests-routes "AT11: reads only the interest field" |
| AT12 | T04 | unit + manual | flows "AT12: proxy unreachable never calls getUser", "AT12: getUser unreachable"; manual M9 |
| P4 (read failure, no AT) | T04, T06 | unit + source + manual | flows "P4: read fails shows load_failed"; interests-copy "P4: load-failed copy and retry"; manual M16 |
| AT13 | T02, T04, T01, T06 | unit + DB | core "AT13: rejects …" cases; flows "AT13: invalid input stores nothing"; pgTAP check-constraint cases; interests-copy "failure copy" |
| AT14 | T02, T04, T01 | unit + DB | core "AT14: retired values hidden"; flows "AT14: stored retired value"; pgTAP "a retired-looking id is storable by shape" |
| AT15 | T06, T01 | source + DB + manual | interests-copy "AT15: ref guard and disabled tiles"; core "saveNotice"; pgTAP "consecutive sets leave one row"; manual M10 |
| AT16 | T01 | DB + manual | pgTAP "last set wins"; manual M11 |
| AT17 | T04, T02 | unit + manual | flows "AT17: write fails"; core saveNotice; manual M12 |
| AT18 | T05, T06 | unit + manual | interests-routes "AT18: headers cover the screen"; interests-copy "AT18: reloads on restore"; manual M13 |
| AT19 | T03 | unit (source) + manual | `src/app/accounts-separation.test.ts` "my-interests R16: session code never reads interests"; manual M14 |
| AT20 | T03 | unit (source) | accounts-separation (same scan covers `src/lib/llm`, `src/lib/places`, session flows); existing request fixture tests unchanged |
| AT21 | T01 | DB | pgTAP "only user_id and interests", "primary key user_id" |
| AT22 | T01, T07 | DB + script | pgTAP "row goes with the auth user"; `scripts/auth-check.mjs` "AT22 interests go with the account" (hosted); deletion failure: existing `src/lib/flows/account.test.ts` `handleDeleteAccount` failure cases (a failed delete removes nothing, and the cascade is in the same statement) |
| AT23 | T01, T03 | DB + source | pgTAP "cleanup functions keep interests"; accounts-separation "AT23: cleanup never names interests" |
| AT24 | T01, T07 | DB + script | pgTAP RLS/grants/role cases; auth-check "AT41 data API denies the publishable key" extended to the table and function |
| AT25 | T04, T05, T06 | unit | flows console-spy afterEach; interests-routes "AT25: no console, no query"; T02 LogEvent names |

Manual checks M1–M16 are written out in T07 (local, two browsers, password tester created in local Studio). They go in the PR.

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | account_interests migration, pgTAP and types | sonnet | none | A | todo |
| T02 | Core interest rules and log events | sonnet | none | A | todo |
| T03 | Proxy matcher and separation scans | sonnet | none | A | todo |
| T04 | Interests flows (load and save) | sonnet | T02, T03 | B | todo |
| T05 | Data layer, loader and Save action | sonnet | T01, T04 | C | todo |
| T06 | My interests screen | sonnet | T05 | D | todo |
| T07 | Account page link, auth:check, CLAUDE.md, manual checks | sonnet | T06 | E | todo |

T01, T02 and T03 touch disjoint files and may run in parallel (in separate worktrees). Everything else is sequential.

## Questions for the user
None. (Question 1, the read-failure copy, was answered 2026-11-24 with option (b); see P4.)
