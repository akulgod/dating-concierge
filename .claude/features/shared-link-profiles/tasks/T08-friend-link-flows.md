# T08: Friend link flows and data layer

Feature: shared-link-profiles
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02, T03, T05
Covers: AT11, AT13, AT14, AT15, AT18, AT23 (server logic)

## Goal
The anonymous friend side can check a link, save picks and remove answers by code, through a dependency-injected flow that knows nothing about accounts, cookies or sessions. Every dead-link outcome is the same `{ kind: "gone" }`.

## Context to read first
- `CLAUDE.md` (Privacy principle 4 and 6; "Never `console.error(err)`"; `logEvent` only)
- `src/lib/flows/plan-save.ts` (a small injected flow), `src/lib/flows/profiles.test.ts` (console spies + log scan pattern)
- `src/lib/db/plan-save.ts` (fixed error, return-value check)
- `src/lib/core/code.ts` (`isValidCode`), `src/lib/core/profile-links.ts` (T03)
- `src/lib/database.types.ts` (T02: `check_profile_link`, `save_profile_link`, `remove_profile_link`)
- `src/app/accounts-separation.test.ts` (the `S` exclusion lists; T05 added `profile-links.ts`)

## Design (copied from plan.md)
`src/lib/db/friend-link.ts` (`import "server-only"`; every failure throws exactly `new Error("profile_links")`; never reads `error.message`):
- `checkProfileLink(hash: string): Promise<boolean>` → `rpc("check_profile_link", { p_code_hash: hash })`; a non-boolean `data` throws.
- `saveProfileLink(hash: string, interests: readonly string[]): Promise<{ outcome: "saved"; until: string } | { outcome: "limited" } | { outcome: "gone" }>` → `rpc("save_profile_link", { p_code_hash: hash, p_interests: [...interests] })`; `data` must be an array of exactly one `{ outcome, valid_until }`; `saved` needs a string `valid_until` (returned as `until`); anything else throws.
- `removeProfileLink(hash: string): Promise<"removed" | "limited" | "gone">` → `rpc("remove_profile_link", { p_code_hash: hash })`; other values throw.
This file never selects from a table and never mentions `name`, `user_id` or `account_profiles`.

`src/lib/flows/friend-link.ts` (no `server-only`, no db, no `@/lib/auth`, no `core/account*`, no `next/*` imports):
```ts
export async function loadFriendLink(
  deps: { hash(code: string): string; check(hash: string): Promise<boolean>; log(e: LogEvent): void },
  code: unknown,
): Promise<{ kind: "open" } | { kind: "gone" } | { kind: "failed" }>
```
- `typeof code !== "string" || !isValidCode(code)` → `{ kind: "gone" }` (no hash, no check).
- `check(hash(code))`: false → `gone`; true → `open`; throws → log `profile_link_load_failed`, `failed`.

```ts
export async function handleFriendLink(
  deps: { hash(code: string): string;
          save(hash: string, interests: readonly PlacesChipId[]): Promise<{ outcome: "saved"; until: string } | { outcome: "limited" } | { outcome: "gone" }>;
          remove(hash: string): Promise<"removed" | "limited" | "gone">;
          log(e: LogEvent): void },
  input: { op: unknown; code: unknown; interests: unknown[] },
): Promise<FriendLinkState>
```
- `op === "save"`:
  1. `parseFriendPicks(input.interests)`: `"missing"` → `{ kind: "pick_one" }`; `null` → `{ kind: "invalid" }` (before the code; no hash, no DB, no log).
  2. code not a string or `!isValidCode` → `{ kind: "gone" }`.
  3. `save(hash(code), picks)`: `saved` → `{ kind: "saved", until }`; `limited` → `{ kind: "limited" }`; `gone` → `{ kind: "gone" }`; throws → log `profile_link_save_failed`, `{ kind: "failed" }`.
- `op === "remove"`:
  1. code malformed → `gone`.
  2. `remove(hash(code))`: `removed` → `{ kind: "removed" }`; `limited`; `gone`; throws → log `profile_link_save_failed`, `failed`.
- Any other `op` → `{ kind: "failed" }` (no log).
- Always return fresh literal objects of exactly these shapes, so a dead link never differs by cause.

`src/app/accounts-separation.test.ts`: add `"friend-link.ts"` to both `S` exclusion lists (flows and db). These are not session files; T10 adds the scans proving session code never references them.

## Files
- Create: `src/lib/db/friend-link.ts`, `src/lib/flows/friend-link.ts`, `src/lib/flows/friend-link.test.ts`
- Modify: `src/app/accounts-separation.test.ts` (two exclusion entries only)

## Steps
1. Write `flows/friend-link.test.ts`; see it fail.
2. Implement; add the exclusions. `npx vitest run src/lib/flows/friend-link.test.ts src/app/accounts-separation.test.ts`; `npm run check`; `npm test`.

## Tests
`src/lib/flows/friend-link.test.ts`. Console spies (`warn`, `error`, `log`) must never be called. `afterEach`: `JSON.stringify(log.mock.calls)` contains none of `"CODE"`, `"HASH"`, `"eat"`, `"games"`, `"Sam"`, `"boom"`, `"Error"`. `hash` fake: `(c) => "HASH:" + c`. Valid code `"CODEabc123XY"` (12 chars). Random valid code `"Zq8Lm2Np4Rt6"`.

describe `loadFriendLink`:
- "open": check true → `{ kind: "open" }`; check got `"HASH:CODEabc123XY"`.
- "AT18 every dead code looks the same": `"abc"` (malformed), `""`, `123`, `"has space 12"`, and a valid-shaped code whose check is false → each `toStrictEqual({ kind: "gone" })`; for the malformed ones `hash` and `check` were not called.
- "load failure": check throws `new Error("boom CODEabc123XY")` → `{ kind: "failed" }`; log exactly `["profile_link_load_failed"]`.

describe `handleFriendLink` save:
- "AT11 saves": interests `["games","eat"]` → `{ kind: "saved", until: "2027-01-02T10:00:00+00:00" }` (save fake returns that `until`); save got `("HASH:CODEabc123XY", ["eat","games"])`.
- "AT13 refusals touch nothing": `[]` → `{ kind: "pick_one" }`; 7 ids, `["eat","eat"]`, `["bowling"]` → `{ kind: "invalid" }`; in all four `hash` and `save` were not called and nothing was logged. `[]` with a malformed code also gives `pick_one` (the code is not checked first).
- "AT14 limited": save → `{ outcome: "limited" }` → `{ kind: "limited" }`.
- "AT18 gone is one shape": save → `gone` for the valid code, and a malformed code `"abc"` with valid picks → both `toStrictEqual({ kind: "gone" })`; save not called for `"abc"`.
- "AT23 save failure logs only the fixed name": save throws `new Error("violates check … eat CODEabc123XY")` → `failed`; log exactly `["profile_link_save_failed"]`.

describe `handleFriendLink` remove:
- "AT15 removes": remove → `removed` → `{ kind: "removed" }`; remove got `"HASH:CODEabc123XY"`; save not called.
- "AT14 limited": `limited` → `{ kind: "limited" }`.
- "AT18 gone": remove → `gone` and malformed code → both `{ kind: "gone" }`.
- "remove failure": throws → `failed`; log `["profile_link_save_failed"]`.
- "unknown op": `{ op: "delete" }` → `{ kind: "failed" }`; nothing called, no log.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] One commit on `feat/shared-link-profiles`: `T08: Friend link flows and data layer`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The page and action (T09). Scans (T10).

## Notes / blocked reason
- If plan question 1 is decided as "removal is never limited", `remove` can still return `limited` from an older database; keep the mapping.
