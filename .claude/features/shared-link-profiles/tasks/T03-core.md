# T03: Core: link rows, friend-link rules and log names

Feature: shared-link-profiles
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT4, AT5, AT8, AT9, AT11, AT13, AT20, AT21, AT23 (pure rules)

## Goal
Pure, tested rules for the new row types (waiting asks, link-filled profiles), their lines and order, the friend link constants and states, the saved-until text, and three new fixed log names.

## Context to read first
- `CLAUDE.md` ("Put new rules here"; "Client modules must never reach `node:crypto`"; Comments convention)
- `src/lib/core/profiles.ts` + `profiles.test.ts`
- `src/lib/core/friends-plan.ts` + `friends-plan.test.ts`
- `src/lib/core/places.ts` (`PLACES_CHIP_IDS`, `chipLabel`), `src/lib/core/log-event.ts`

## Design (copied from plan.md)
`src/lib/core/profiles.ts` changes:
```ts
export type ProfileRow = { id: string; kind: ProfileKind; name: string; interests: PlacesChipId[]; link?: { valid: boolean } };
export type AskRow = { id: string; name: string; linkValid: boolean };

toProfileRow(raw): ProfileRow | null
  // source missing or "holder": today's behaviour; the result has NO `link` key.
  // source "link": kind must be "friend" and interests non-empty → { id, kind, name, interests, link: { valid: raw.link_valid === true } }.
  // any other source value, or "link" with null/empty interests → null. Never copies other raw keys.
toAskRow(raw): AskRow | null
  // raw.source === "link", kind "friend", interests null or [], string id and name → { id, name, linkValid: raw.link_valid === true }; else null.

export type FriendItem = { type: "profile"; row: ProfileRow } | { type: "ask"; row: AskRow };
export function friendItems(friends: readonly ProfileRow[], asks: readonly AskRow[]): FriendItem[]
  // one list in sortProfiles order (lowercase localeCompare "en", then raw name, then id). Extract that
  // comparator into a local `byName(a: { id; name }, b: { id; name })` used by both.
export const hasLinkRows = (profiles: readonly ProfileRow[], asks: readonly AskRow[]): boolean
  // asks.length > 0 || profiles.some((p) => p.link !== undefined)
export const askLine = (a: Pick<AskRow, "name">): string => `${a.name} · Waiting for their answers`;
profileLine(p): unchanged without `link`; with `link`: `${p.name} · ${interestLabels(p.interests)} · Filled in by them`.
  (Its parameter type widens to Pick<ProfileRow, "name" | "interests" | "link">.)
```

New `src/lib/core/profile-links.ts` (client-safe: imports only `./profiles` and `./places` types/values; never `./token`, `./random`, `./account*`, `node:*`):
```ts
// Must equal the SQL functions: 30-day links, 10 saves per hour (removal is never limited), 5 waiting asks.
export const FRIEND_LINK_DAYS = 30;
export const FRIEND_LINK_TAPS_PER_HOUR = 10;
export const WAITING_ASKS_MAX = 5;
export const friendLinkPath = (code: string): string => `/f/${code}`;
export const FRIEND_SHARE_TEXT = "What do you enjoy doing? Tap a few things so I can plan stuff we'll both like:";
export const FRIEND_LINK_FIELDS = { op: "op", code: "code", interest: "interest" } as const;
export const FRIEND_LINK_OPS = ["save", "remove"] as const;
export const LINK_ROW_FIELDS = { op: "op", id: "id", name: "name" } as const;
export const LINK_ROW_OPS = ["new_link", "stop_link", "rename"] as const;
export const ASK_NAME_FIELD = "name";
export const parseFriendPicks = (values: unknown[]): PlacesChipId[] | "missing" | null => parseProfileInterests(values);
export function untilText(iso: string, timeZone?: string): string
  // new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone }).format(new Date(iso))
export const savedMessage = (iso: string, timeZone?: string): string =>
  `Thanks, your picks are saved. You can change them with this link until ${untilText(iso, timeZone)}.`;

export type AskState = { kind: "idle" } | { kind: "asked"; name: string; code: string } | { kind: "name_invalid" }
  | { kind: "name_taken" } | { kind: "limit" } | { kind: "waiting_limit" } | { kind: "failed" };
export type LinkRowState = { kind: "idle" } | { kind: "linked"; code: string } | { kind: "stopped" } | { kind: "renamed" }
  | { kind: "name_invalid" } | { kind: "name_taken" } | { kind: "not_found" } | { kind: "failed" };
export type FriendLinkState = { kind: "idle" } | { kind: "saved"; until: string } | { kind: "pick_one" } | { kind: "invalid" }
  | { kind: "limited" } | { kind: "removed" } | { kind: "gone" } | { kind: "failed" };
export const ASK_IDLE: AskState = { kind: "idle" };
export const LINK_ROW_IDLE: LinkRowState = { kind: "idle" };
export const FRIEND_LINK_IDLE: FriendLinkState = { kind: "idle" };
```

`src/lib/core/log-event.ts`: add `"profile_link_create_failed" | "profile_link_save_failed" | "profile_link_load_failed"` to `LogEvent`, and append to the header comment: "Friend links: never log codes, code hashes, names, interests, profile ids or auth user ids."

## Files
- Create: `src/lib/core/profile-links.ts`, `src/lib/core/profile-links.test.ts`
- Modify: `src/lib/core/profiles.ts`, `src/lib/core/profiles.test.ts`, `src/lib/core/friends-plan.test.ts`, `src/lib/core/log-event.ts`

## Steps
1. Write the tests below; run `npx vitest run src/lib/core/profiles.test.ts src/lib/core/profile-links.test.ts src/lib/core/friends-plan.test.ts`; see the new ones fail.
2. Implement. `npm run check`; `npm test` (existing profile, friends-plan and client-bundle tests must stay green; `friends-plan.ts` itself needs no change).

## Tests
`src/lib/core/profiles.test.ts` (add):
- "toProfileRow keeps holder rows as before": `{ id: "a", kind: "friend", name: "Sam", interests: ["eat"], source: "holder", link_valid: false, updated_at: "2026-12-01" }` → exactly `{ id: "a", kind: "friend", name: "Sam", interests: ["eat"] }` (`toStrictEqual`, no `link` key, no timestamp). Missing `source` gives the same.
- "AT5 toProfileRow marks link-filled rows": `source: "link", interests: ["games","eat"], link_valid: true` → `{ …, interests: ["eat","games"], link: { valid: true } }`; `link_valid` missing → `link: { valid: false }`.
- "toProfileRow drops waiting, unknown-source and link groups": `source: "link", interests: null` → null; `source: "x"` → null; `source: "link", kind: "group", interests: ["eat"]` → null.
- "AT4 toAskRow": waiting raw → `{ id, name, linkValid: true }` (exact, `toStrictEqual`); `interests: []` also an ask; a filled link row, a holder row, and `kind: "group"` → null.
- "AT8 rows never carry timestamps": `JSON.stringify` of both results for raws with `created_at`/`updated_at`/`expires_at` contains no `"20`.
- "friendItems merges in name order": profiles `zoe`, `Alex` and asks `bea`, `Mia` → names in order `Alex, bea, Mia, zoe` with the right `type`s.
- "AT9 hasLinkRows": `([], [])` false; holder rows only false; one ask true; one profile with `link` true.
- "lines": `askLine({ name: "Sam" })` = `"Sam · Waiting for their answers"`; `profileLine({ name: "Sam", interests: ["eat","games"], link: { valid: false } })` = `"Sam · Eat, Games · Filled in by them"`; the existing holder line test unchanged.

`src/lib/core/profile-links.test.ts`:
- "fixed values": `FRIEND_LINK_DAYS` 30, `FRIEND_LINK_TAPS_PER_HOUR` 10, `WAITING_ASKS_MAX` 5; `friendLinkPath("AbC123xyz789")` = `"/f/AbC123xyz789"`; `FRIEND_SHARE_TEXT` exactly the string above.
- "AT13 parseFriendPicks": `[]` → `"missing"`; 7 ids → null; `["eat","eat"]` → null; `["bowling"]` → null; `[1]` → null; `["games","eat"]` → `["eat","games"]`.
- "AT11 untilText": `untilText("2027-01-02T10:00:00Z", "UTC")` = `"2 January"`; `untilText("2027-01-01T23:30:00Z", "Pacific/Auckland")` = `"2 January"`; `savedMessage("2027-01-02T10:00:00Z", "UTC")` = `"Thanks, your picks are saved. You can change them with this link until 2 January."`.
- "client-safe": the file's source (read with `readFileSync`) contains no `node:`, `./token`, `./random` or `./account`.

`src/lib/core/friends-plan.test.ts` (add):
- "AT20 sets are copied at Next": with a link-filled `sam` (`interests: ["eat"], link: { valid: true }`), select it and `next` with that list → `sets` = `[["eat"]]`. Mutating a new profiles array to `["parks"]` afterwards and dispatching `back` then reading the old setup state: the earlier state's `sets` is still `[["eat"]]` (states are snapshots; the reducer never reads profiles outside `next`).
- "AT21 a new plan uses the latest picks": after the change, `start` → toggle sam → `next` with the `["parks"]` list → `[["parks"]]`.
- "AT4 asks can't be selected": `toMixInSets(["ask-id"], profiles)` with no profile of that id → `[]` (asks are never in the profiles list).

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] One commit on `feat/shared-link-profiles`: `T03: Core: link rows, friend-link rules and log names`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any flow, db or UI code. `maskAnalyticsUrl` (T10).

## Notes / blocked reason
