# T05: Holder link flows, data layer and actions

Feature: shared-link-profiles
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01, T03
Covers: AT1, AT2, AT3, AT6, AT23, AT27 (server logic)

## Goal
A signed-in holder can ask a friend (get a code once), make a new link, stop a link and rename a filled profile, through a dependency-injected flow and two Server Actions. Only fixed states and fixed log names come out.

## Context to read first
- `CLAUDE.md` (Accounts gotchas; "`use server` files may only export async functions"; "Never `redirect()` …"; `accounts-separation.test.ts` excludes account files by name)
- `src/lib/flows/profiles.ts` + `profiles.test.ts` (copy the `check(auth)` pattern, the fake auth, the console spies and the afterEach log scan)
- `src/lib/db/profiles.ts` (fixed error, return-value checks)
- `src/app/account/profiles/actions.ts`, `src/app/account/plans/actions.ts` (`generateToken`/`hashToken` wiring)
- `src/lib/core/code.ts` (`generateCode`), `src/lib/core/token.ts` (`hashToken`), `src/lib/core/profile-links.ts` (T03)
- `src/app/accounts-separation.test.ts` (the `S` file list)

## Design (copied from plan.md)
`src/lib/db/profile-links.ts` (`import "server-only"`; every failure throws exactly `new Error("profile_links")`; never reads `error.message`; any return value outside the listed words throws the same error):
- `askFriend(userId: string, p: { name: string; key: string; hash: string }): Promise<"created" | "limit" | "waiting_limit" | "duplicate">` → `rpc("create_profile_ask", { p_user, p_name, p_name_key, p_code_hash })`.
- `renewLink(userId: string, id: string, hash: string): Promise<"renewed" | "not_found">` → `rpc("renew_profile_link", { p_user, p_id, p_code_hash })`.
- `stopLink(userId: string, id: string): Promise<"stopped" | "not_found">` → `rpc("stop_profile_link", { p_user, p_id })`.
- `renameLinkProfile(userId: string, id: string, p: { name: string; key: string }): Promise<"renamed" | "not_found" | "duplicate">` → `rpc("rename_account_profile", { p_user, p_id, p_name, p_name_key })`.

`src/lib/flows/profile-links.ts` (no `server-only`, no db imports):
```ts
type Auth = Pick<AuthPort, "getUser"> | null;
export async function handleAskFriend(
  deps: { available: boolean; auth: Auth; newCode(): { code: string; hash: string };
          ask(userId: string, p: { name: string; key: string; hash: string }): Promise<"created" | "limit" | "waiting_limit" | "duplicate">;
          log(e: LogEvent): void },
  input: { name: unknown },
): Promise<AskState | { kind: "signed_out" }>
```
1. `!available || auth === null` → `signed_out`.
2. `normaliseProfileName(input.name)` not ok → `name_invalid` (no getUser, no DB, no log).
3. getUser throws or unreachable → log `account_check_failed`, `failed`; not a user or `summariseAccount(user) === null` → `signed_out`.
4. `newCode()`, then `ask(user.id, { name, key, hash })`: `created` → `{ kind: "asked", name, code }`; `limit` → `limit`; `waiting_limit` → `waiting_limit`; `duplicate` → `name_taken`. Throws → log `profile_link_create_failed`, `failed`.

```ts
export async function handleLinkRow(
  deps: { available: boolean; auth: Auth; newCode(): { code: string; hash: string };
          renew(userId: string, id: string, hash: string): Promise<"renewed" | "not_found">;
          stop(userId: string, id: string): Promise<"stopped" | "not_found">;
          rename(userId: string, id: string, p: { name: string; key: string }): Promise<"renamed" | "not_found" | "duplicate">;
          log(e: LogEvent): void },
  input: { op: unknown; id: unknown; name: unknown },
): Promise<LinkRowState | { kind: "signed_out" }>
```
1. Unavailable → `signed_out`.
2. `op` not in `LINK_ROW_OPS` → `failed` (no getUser, no log).
3. `op === "rename"` and the name is invalid → `name_invalid` (no getUser).
4. getUser as above.
5. `id` not `z.uuid()` → `not_found` (no DB).
6. `new_link`: `newCode()`; `renew` → `renewed` → `{ kind: "linked", code }`; `not_found` → `not_found`; throws → log `profile_link_create_failed`, `failed`.
   `stop_link`: `stopped` → `stopped`; `not_found`; throws → log `profiles_save_failed`, `failed`.
   `rename`: `renamed` → `renamed`; `not_found`; `duplicate` → `name_taken`; throws → log `profiles_save_failed`, `failed`.

`src/app/account/profiles/link-actions.ts` (`"use server"`, exactly two exported async functions; no try, so `redirect` can throw):
```ts
const newCode = () => { const code = generateCode(); return { code, hash: hashToken(code) }; };
export async function askFriendAction(_prev: AskState, formData: FormData): Promise<AskState>
  // handleAskFriend({ available: accountEnv().available, auth: await authPort(), newCode, ask: askFriend, log: logEvent },
  //                 { name: formData.get(ASK_NAME_FIELD) })
  // signed_out → redirect(PROFILES_PATH); asked → refresh(); return r
export async function linkRowAction(_prev: LinkRowState, formData: FormData): Promise<LinkRowState>
  // handleLinkRow({ …, renew: renewLink, stop: stopLink, rename: renameLinkProfile, … },
  //   { op: formData.get(LINK_ROW_FIELDS.op), id: formData.get(LINK_ROW_FIELDS.id), name: formData.get(LINK_ROW_FIELDS.name) })
  // signed_out → redirect(PROFILES_PATH); linked | stopped | renamed | not_found → refresh(); return r
```
The code is returned only in the action state; never put in a URL, title, cookie or log.

`src/app/accounts-separation.test.ts`: add `"profile-links.ts"` to both exclusion lists of `S` (`dir("src/lib/flows", [...])` and `dir("src/lib/db", [...])`), because these are account files (they call `getUser(` and name `p_user`). No other change there in this task.

## Files
- Create: `src/lib/db/profile-links.ts`, `src/lib/flows/profile-links.ts`, `src/lib/flows/profile-links.test.ts`, `src/app/account/profiles/link-actions.ts`
- Modify: `src/app/accounts-separation.test.ts` (two exclusion entries only)

## Steps
1. Write `flows/profile-links.test.ts`; see it fail.
2. Implement db, flow and actions; add the two exclusions.
3. `npx vitest run src/lib/flows/profile-links.test.ts src/app/accounts-separation.test.ts`; `npm run check`; `npm test`.

## Tests
`src/lib/flows/profile-links.test.ts`. Copy from `flows/profiles.test.ts`: user `U` (id `"u-1"`), `ID`/`OTHER` uuids, the console spies that must never be called, and an `afterEach` asserting `JSON.stringify(log.mock.calls)` contains none of `"u-1"`, `"Sam"`, `"sam"`, `"CODE"`, `"HASH"`, `"eat"`, `"boom"`, `"Error"`. `newCode` fake returns `{ code: "CODEabc123XYZ", hash: "HASH…" }` (put `CODE`/`HASH` in the values so the scan bites).

describe `handleAskFriend`:
- "AT1 ask returns the code once": ask resolves `created` → `{ kind: "asked", name: "Sam", code: "CODEabc123XYZ" }`; ask got `("u-1", { name: "Sam", key: "sam", hash: <fake hash> })`; `newCode` called once.
- "AT2 names": `"  Sam  "` → name `"Sam"`; `"sam@x.io"`, `"Sam 0712345"`, `"a".repeat(31)` → `name_invalid` with getUser, newCode and ask not called; `"Zoë"` → asked. `ask` resolving `duplicate` → `name_taken`.
- "AT3 limits": `waiting_limit` → `{ kind: "waiting_limit" }`; `limit` → `{ kind: "limit" }`.
- "AT23 failure logs only the fixed name": ask throws `new Error("duplicate key … Sam CODEabc")` → `failed`; log exactly `["profile_link_create_failed"]`.
- "signed out / unavailable / unreachable": none → `signed_out`, no ask; `available: false` → `signed_out`; getUser throws → `failed`, log `["account_check_failed"]`.
- "user id only from the sign-in": an input object with an extra `user_id: "evil"` → ask receives `"u-1"`.

describe `handleLinkRow`:
- "AT6 new link": `{ op: "new_link", id: ID }`, renew `renewed` → `{ kind: "linked", code: "CODEabc123XYZ" }`; renew got `("u-1", ID, hash)`.
- "AT6 stop link": stop `stopped` → `{ kind: "stopped" }`; stop got `("u-1", ID)`; newCode not called.
- "rename": `{ op: "rename", id: ID, name: "Sammy" }` → `renamed`; rename got `("u-1", ID, { name: "Sammy", key: "sammy" })`; `duplicate` → `name_taken`; invalid name → `name_invalid` with no getUser.
- "AT27 another account's row equals a random id": renew/stop/rename resolving `not_found` for OTHER and for a random uuid → deep-equal `{ kind: "not_found" }` each; `id: "x"` → `not_found` with no DB call; no log.
- "unknown op": `{ op: "edit" }` → `failed`, no getUser, no log.
- "AT23 failures": renew throws → log `["profile_link_create_failed"]`; stop throws → `["profiles_save_failed"]`; rename throws → `["profiles_save_failed"]`; all return `failed`.
- "signed out": `signed_out`, no DB call.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes (including `accounts-separation.test.ts`)
- [ ] One commit on `feat/shared-link-profiles`: `T05: Holder link flows, data layer and actions`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- UI (T06, T07). Source tests of `link-actions.ts` (T07). Friend side (T08).

## Notes / blocked reason
Deviation: the test log scan omits the "eat" needle, because it is a substring of the fixed event name `profile_link_create_failed`. In the shared-link rename path, `name_invalid` is checked before getUser as designed.
