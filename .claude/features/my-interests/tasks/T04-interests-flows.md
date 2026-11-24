# T04: Interests flows (load and save)

Feature: my-interests
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02, T03
Covers: P4 (read failure), AT2, AT3, AT5, AT7, AT8, AT9, AT10, AT11, AT12, AT13, AT14, AT17, AT25

## Goal
`src/lib/flows/interests.ts` holds the dependency-injected `loadInterests` and `handleSaveInterests`, unit-tested with fakes. Every access and failure rule of the screen and its Save is decided here.

## Context to read first
- `CLAUDE.md` (`src/lib/flows/`: DI, no `server-only`, no db imports; R24 `getUser()` on every account request; tokens never refresh during render)
- `.claude/features/my-interests/spec.md` R2–R5, R9–R12, R22
- `src/lib/flows/account.ts` (`loadAccount`, `handleDeleteAccount`: the pattern to mirror, including `check()`)
- `src/lib/flows/account.test.ts` (fakes, the console spy, the forbidden-text `afterEach`)
- `src/lib/core/interests.ts` (T02), `src/lib/core/account.ts` (`summariseAccount`, `UserCheck`)

## Design (copied from plan.md)
```ts
import type { AuthPort } from "./account";
export type InterestsView = { kind: "unavailable" } | { kind: "unreachable" } | { kind: "load_failed" } | { kind: "signed_out" } | { kind: "signed_in"; selected: InterestId[] };
export async function loadInterests(deps: {
  available: boolean;
  auth: Pick<AuthPort, "getUser"> | null;
  proxyCheck: string | null;
  read(userId: string): Promise<unknown>; // stored `interests` value, or null when no row; throws on storage error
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
1. `!available` or `auth === null` → `{ kind: "unavailable" }` (nothing called).
2. `proxyCheck !== "ok"` → log `account_check_failed` → `{ kind: "unreachable" }`, **without calling `getUser()`**. The page can't write cookies, so it must never refresh tokens itself.
3. `r = await auth.getUser()` (a throw → `{ kind: "unreachable" }` as the check result). `unreachable` → log `account_check_failed` → `unreachable`.
4. `none`, or a `user` where `summariseAccount(r.user) === null` → `{ kind: "signed_out" }`.
5. `raw = await read(r.user.id)`. A throw → log `interests_load_failed` → `{ kind: "load_failed" }` (P4: its own view and copy, distinct from the sign-in check failure).
6. → `{ kind: "signed_in", selected: visibleInterests(raw) }`.

`handleSaveInterests`:
1. `!available` or `auth === null` → `{ kind: "signed_out" }` (nothing called).
2. `ids = parseInterests(input)`. `null` → `{ kind: "failed" }`, with **no `getUser`, no `write`, no log**.
3. `r = await auth.getUser()` (a throw → `unreachable`). `unreachable` → log `account_check_failed` → `failed`. `none`, or a `user` with a null `summariseAccount` → `signed_out`.
4. `await write(r.user.id, ids)`. A throw → log `interests_save_failed` → `failed`.
5. `ids.length === 0` → `{ kind: "cleared" }`, else `{ kind: "saved", selected: ids }`.

Every return is a freshly built object (the client compares states by identity). Nothing logs, throws or returns the user id. The only selection returned is the holder's own. Never call `console.*`.

## Files
- Create: `src/lib/flows/interests.ts`, `src/lib/flows/interests.test.ts`

## Steps
1. Write the tests. Run `npx vitest run src/lib/flows/interests.test.ts` and watch them fail.
2. Implement the flows.
3. `npm run check`, `npm test` (the T03 separation scan excludes `flows/interests.ts` by name; confirm it's still green).

## Tests
File `src/lib/flows/interests.test.ts`. Fixtures as in `account.test.ts`: `U = { id: "u-1", email: "ada@example.invalid", created_at: "2026-11-22T10:00:00Z", user_metadata: { full_name: "Ada" }, app_metadata: { providers: ["email"] } }` and a second `Y = { …U, id: "u-2", email: "yan@example.invalid" }`. `beforeEach` spies on `console.warn/error/log` (mocked). `afterEach` asserts that none was called, and that `JSON.stringify(log.mock.calls)` contains none of `"u-1"`, `"u-2"`, `"ada@"`, `"eat"`, `"coffee"`, `"Error"`.

`loadInterests`:
- "AT8: unavailable calls nothing": `available: false` with a `getUser` spy and a `read` spy → `{kind:"unavailable"}`, neither called. `auth: null` → `unavailable`.
- "AT12: proxy unreachable never calls getUser": `proxyCheck: "unreachable"` and separately `null` → `{kind:"unreachable"}`, `getUser` and `read` not called, `log` called once with `account_check_failed`.
- "AT12: getUser unreachable": `getUser → {kind:"unreachable"}` → `unreachable`, `read` not called, logs `account_check_failed`. A `getUser` that throws → same.
- "AT7: signed out": `getUser → {kind:"none"}` → `{kind:"signed_out"}`, `read` not called, nothing logged. A user with `email: null` → `signed_out`.
- "AT1: nothing saved": `read → null` → `{kind:"signed_in", selected: []}`, and `read` was called with exactly `"u-1"`.
- "AT2: saved set reloads": `read → ["eat","coffee","games"]` → `selected: ["eat","coffee","games"]`.
- "AT14: stored retired value": `read → ["eat","nightclubs"]` → `selected: ["eat"]`.
- "AT11: reads only the caller's row": `getUser → user(U)`, and `read` is a fake keyed by id (`{"u-1": ["eat"], "u-2": ["parks"]}`) → `selected: ["eat"]`; `read` called once with `"u-1"`.
- "P4: read fails shows load_failed": `read` throws `new Error("boom u-1")` → `{kind:"load_failed"}` (not `unreachable`), logs exactly `["interests_load_failed"]` (and the afterEach proves the message didn't leak).

`handleSaveInterests` (fake `write` recording calls into an in-memory map `store: Record<string, string[]>`, deleting the key on `[]`):
- "AT2/AT3: saves the selection": input `["eat","coffee","games"]` → `{kind:"saved", selected:["eat","coffee","games"]}`, `store["u-1"]` equals it. Then `["eat","coffee","parks"]` → `store["u-1"]` = `["eat","coffee","parks"]`.
- "AT4: one and six": `["parks"]` and all six → saved, with the store matching.
- "AT5: clear": a store with `u-1: ["eat"]`, input `[]` → `{kind:"cleared"}`, `write` called with `("u-1", [])`, and `"u-1"` absent from the store.
- "canonical order": input `["games","eat"]` → `write` gets `["eat","games"]`.
- "AT13: invalid input stores nothing": for each of `[...6 ids, "eat"]`, `["eat","eat"]`, `["nightclubs"]`, `["food-drink"]`, `"eat"`, `null`, `[ "x".repeat(5000) ]` → `{kind:"failed"}`, and `getUser`, `write` and `log` were not called. The store still has `u-1: ["eat"]`.
- "AT9/AT10: ended sign-in stores nothing": `getUser → {kind:"none"}` with a valid input → `{kind:"signed_out"}`, `write` not called, nothing logged.
- "auth unreachable on save": `getUser → {kind:"unreachable"}` → `failed`, `write` not called, logs `account_check_failed`.
- "AT11: user id only from the sign-in": `getUser → user(U)`; input is an array the caller couldn't use to name Y (`["eat"]`) → `write` called with first argument exactly `"u-1"`. Also, the input `{ user_id: "u-2", interest: ["eat"] }` (an object, not a list) → `failed`, `write` not called. Y's store entry `["parks"]` is unchanged in both.
- "AT17: write fails": `write` throws `new Error("db down u-1 eat")` → `{kind:"failed"}`, logs exactly `["interests_save_failed"]`, and the store is unchanged.
- "unavailable": `available: false` or `auth: null` → `signed_out`, nothing called.
- "fresh objects": two consecutive failed saves return objects that are `not.toBe` each other.
- "source stays DI": `readFileSync` of `src/lib/flows/interests.ts` contains none of `server-only`, `@/lib/db`, `@/lib/auth`, `console.`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/interests.test.ts` and `npm test` pass
- [ ] One commit on `feat/my-interests`: `T04: Interests flows (load and save)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The real `read` / `write`, the loader and the action (T05). UI (T06).
- Changing `src/lib/flows/account.ts`. Import its `AuthPort` type only.

## Notes / blocked reason
