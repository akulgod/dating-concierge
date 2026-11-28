# T04: Profiles data layer, flows and loader

Feature: group-profiles
Status: done
Model: sonnet
Depends on: T02, T03
Covers: AT4, AT8, AT10, AT11, AT14, AT15, AT17 (server logic)

## Goal
The account side can list, create, update and delete the caller's own profiles. A dependency-injected flow returns only fixed states and logs only fixed event names. The page loader honours the proxy check, as My interests does.

## Context to read first
- `CLAUDE.md` (Accounts: "Call `getUser()`, never `getSession()`"; the proxy sets `x-acct-check` and the page calls `getUser()` only on `ok`; "Tables tied to an account"; `server-only` can't be imported by Vitest)
- `src/lib/flows/interests.ts` + `interests.test.ts` (copy the structure and the fake auth)
- `src/lib/auth/interests.ts`, `src/lib/auth/my-plans.ts` (`loadPlansView`: `connection()`, notice cookie, `parsePlansNotice`)
- `src/lib/db/accounts.ts` (`readAccountInterests` / `writeAccountInterests`: fixed errors), `src/lib/db/my-plans.ts` (scoped queries)
- `src/lib/core/profiles.ts` (T03), `src/lib/database.types.ts` (T02)

## Design (copied from plan.md)
`src/lib/db/profiles.ts` (`import "server-only"`; every failure throws exactly `new Error("account_profiles")`; never reads `error.message`):
- `listProfiles(userId: string): Promise<unknown[]>`: `db().from("account_profiles").select("id, kind, name, interests").eq("user_id", userId)` → `data`.
- `createProfile(userId, p: { kind: ProfileKind; name: string; key: string; interests: readonly string[] }): Promise<"created" | "limit" | "duplicate">`: `rpc("create_account_profile", { p_user: userId, p_kind: p.kind, p_name: p.name, p_name_key: p.key, p_interests: [...p.interests] })`. Any other return value throws.
- `updateProfile(userId, id, p: { name; key; interests }): Promise<"updated" | "not_found" | "duplicate">`: `rpc("update_account_profile", { p_user: userId, p_id: id, … })`. Any other return value throws.
- `deleteProfile(userId, id): Promise<boolean>`: `db().from("account_profiles").delete().eq("id", id).eq("user_id", userId).select("id")` → `data.length === 1`.

`src/lib/flows/profiles.ts` (no `server-only`, no db imports):
```ts
export type ProfilesView =
  | { kind: "unavailable" } | { kind: "unreachable" } | { kind: "load_failed" }
  | { kind: "signed_out"; googleFailed: boolean }
  | { kind: "signed_in"; profiles: ProfileRow[] };
export async function loadProfiles(deps: {
  available: boolean; auth: Pick<AuthPort, "getUser"> | null; proxyCheck: string | null;
  googleFailed: boolean; list(userId: string): Promise<unknown[]>; log(e: LogEvent): void;
}): Promise<ProfilesView>
```
- Order, exactly as `loadInterests`:
  1. `!available || auth === null` → unavailable.
  2. `proxyCheck !== "ok"` → log `account_check_failed`, unreachable (getUser not called).
  3. getUser throws or returns unreachable → log `account_check_failed`, unreachable.
  4. Not a user or `summariseAccount(user) === null` → `signed_out` with `googleFailed`.
  5. `list` throws → log `profiles_load_failed`, `load_failed`.
  6. Else `signed_in` with `sortProfiles(raw.map(toProfileRow).filter(Boolean))`.
```ts
export async function handleSaveProfile(deps: {
  available: boolean; auth: Pick<AuthPort, "getUser"> | null;
  create: typeof createProfile-like; update: typeof updateProfile-like; log(e: LogEvent): void;
}, input: { id: unknown; kind: unknown; name: unknown; interests: unknown[] }): Promise<ProfileActionState | { kind: "signed_out" }>
```
1. Unavailable → `signed_out`.
2. `parseProfileSave(input)`: `name_invalid` → `{ kind: "name_invalid" }`; `interests_missing` → `{ kind: "interests_missing" }`; `invalid` → `{ kind: "failed" }`. No getUser, no DB, no log.
3. getUser: unreachable → log `account_check_failed`, `failed`; none or no summary → `signed_out`.
4. create/update with `user.id`: `created` | `updated` → `saved`; `duplicate` → `name_taken`; `limit` → `limit`; `not_found` → `not_found`; throws → log `profiles_save_failed`, `failed`.
```ts
export async function handleDeleteProfile(deps: { available; auth; remove(userId: string, id: string): Promise<boolean>; log },
  input: { id: unknown }): Promise<ProfileActionState | { kind: "signed_out" }>
```
1. Unavailable → `signed_out`.
2. getUser as above.
3. `id` not a `z.uuid()` → `not_found` (no DB call).
4. `remove`: true → `deleted`; false → `not_found`; throws → log `profiles_delete_failed`, `failed`.

`src/lib/auth/profiles.ts` (`import "server-only"`):
```ts
export async function loadProfilesView(): Promise<ProfilesView> {
  await connection();
  const proxyCheck = (await headers()).get(PROXY_CHECK_HEADER);
  const googleFailed = parsePlansNotice((await cookies()).get(NOTICE_COOKIE)?.value) === "google_failed";
  return loadProfiles({ available: accountEnv().available, auth: await authPort(), proxyCheck, googleFailed, list: listProfiles, log: logEvent });
}
```

## Files
- Create: `src/lib/db/profiles.ts`, `src/lib/flows/profiles.ts`, `src/lib/flows/profiles.test.ts`, `src/lib/auth/profiles.ts`

## Steps
1. Write `flows/profiles.test.ts` with a fake auth (copy `flows/interests.test.ts`'s helper), a fake `log` collecting events, and fake `create`/`update`/`remove`/`list` that record their arguments. Run it and see it fail.
2. Implement the three files; `npx vitest run src/lib/flows/profiles.test.ts`; `npm run check`.

## Tests
`src/lib/flows/profiles.test.ts`, describe `loadProfiles`:
- "AT15 unavailable calls nothing": `available: false` → unavailable; `list` and getUser not called; no log.
- "AT15 proxy unreachable never calls getUser": `proxyCheck: "unreachable"` → unreachable; getUser not called; log `["account_check_failed"]`.
- "getUser unreachable": unreachable; log `["account_check_failed"]`; list not called.
- "AT13 signed out shows nothing": `{ kind: "signed_out", googleFailed: false }`; list not called. With `googleFailed: true` → it's carried.
- "AT1 empty": list `[]` → `{ kind: "signed_in", profiles: [] }`.
- "AT5 sorted rows, own user only": list returns zoe/Alex/mia rows → sorted; the list fake received exactly the fake user's id.
- "drops malformed rows": a row with `kind: "x"` is dropped.
- "AT15 read fails": list throws `new Error("boom Sam")` → `load_failed`; log is exactly `["profiles_load_failed"]` (the error text never reaches log).

Describe `handleSaveProfile`:
- "AT4 saves a create": `{ id: "", kind: "friend", name: "Sam", interests: ["eat","games"] }` → `saved`; create got `(userId, { kind: "friend", name: "Sam", key: "sam", interests: ["eat","games"] })`.
- "AT11 saves an update": a uuid id with `"Sammy"` and `["eat","coffee"]` → `saved`; update got `(userId, id, { name: "Sammy", key: "sammy", interests: ["eat","coffee"] })`.
- "AT8 duplicate": create resolves `duplicate` → `name_taken`.
- "AT10 limit": create resolves `limit` → `limit`.
- "AT6/AT7 invalid name touches nothing": `name: "sam@x.io"` → `name_invalid`; getUser, create and update are not called; no log.
- "AT9 interests": `[]` → `interests_missing`; `["bowling"]` → `failed`; no DB call, no log for both.
- "AT14 other account equals random id": update resolving `not_found` for an id the fake treats as "another account's" and for a random uuid gives deep-equal results (`{ kind: "not_found" }`); no log.
- "AT17 save failure logs only the fixed name": create throws `new Error("duplicate key (…)=(…, sam)")` → `failed`; log is exactly `["profiles_save_failed"]`.
- "signed out": getUser none → `signed_out`, no DB call. Unavailable → `signed_out`.
- "user id only from the sign-in": an input with an extra `user_id` field is ignored; create receives the fake user's id.

Describe `handleDeleteProfile`:
- "AT12 deletes": remove → true → `deleted`; called with `(userId, id)`.
- "AT14 delete of another's or a random id": remove → false → `not_found`, same object for both; `id: "x"` → `not_found` with no remove call.
- "delete failure": remove throws → `failed`; log `["profiles_delete_failed"]`.
- "signed out": `signed_out`, no remove call.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/profiles.test.ts` passes; `npm test` passes
- [ ] One commit on `feat/group-profiles`: `T04: Profiles data layer, flows and loader`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The page, actions and UI (T07, T08). Proxy (T05). Scans (T10).

## Notes / blocked reason
