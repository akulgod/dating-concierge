# T03: Core profile rules and fixed values

Feature: group-profiles
Status: done
Model: sonnet
Depends on: none
Covers: AT5, AT6, AT7, AT8, AT9 (rules), AT4/AT11 (row line)

## Goal
`src/lib/core/profiles.ts` holds every Friends & groups rule as pure, client-safe functions with Vitest tests. The shared path constant and the three fixed log event names exist.

## Context to read first
- `CLAUDE.md` (`src/lib/core` holds the rules; comments explain the code, no spec ids; fixed `logEvent` names)
- `src/lib/core/interests.ts` (style, `PLACES_CHIP_IDS` reuse), `src/lib/core/places.ts` (`PLACES_CHIP_IDS`, `chipLabel`), `src/lib/core/text-checks.ts` (`isContactLike`, `hasControlChars`), `src/lib/core/account.ts` (`ACCOUNT_PATH`), `src/lib/core/log-event.ts`

## Design (copied from plan.md)
`src/lib/core/account.ts`: add `export const PROFILES_PATH = "/account/profiles";` next to `ACCOUNT_PATH`.

`src/lib/core/log-event.ts`: add `"profiles_load_failed" | "profiles_save_failed" | "profiles_delete_failed"` to `LogEvent`. Extend the header comment: "Friends & groups: never log names, interests, profile ids or auth user ids."

`src/lib/core/profiles.ts` imports only `zod`, `./places`, `./text-checks` and `./account`, with no Node or server imports:
- `PROFILE_KINDS = ["friend", "group"] as const`; `type ProfileKind`.
- `PROFILE_LIMITS = { friend: 20, group: 10 } as const` (must equal the SQL function).
- `PROFILE_NAME_MAX = 30`; `PROFILE_INTEREST_IDS = PLACES_CHIP_IDS`.
- `PROFILE_FIELDS = { id: "id", kind: "kind", name: "name", interest: "interest" } as const`.
- `export { PROFILES_PATH } from "./account";`
- `nameKey(name: string): string` → `name.toLowerCase()`.
- `normaliseProfileName(raw: unknown): { ok: true; name: string; key: string } | { ok: false }`:
  1. Must be a string with `length ≤ 200`, else `{ ok: false }`.
  2. `s = raw.normalize("NFC")`.
  3. Refuse if `hasControlChars(s)`, or `/[\p{Cc}  <>]/u.test(s)`, or `isContactLike(s)`.
  4. `s = s.replace(/^ +| +$/g, "").replace(/ {2,}/g, " ")`.
  5. Refuse unless `1 ≤ [...s].length ≤ 30`.
  6. Return `{ ok: true, name: s, key: nameKey(s) }`.

  Every other printable character is allowed.
- `parseProfileInterests(values: unknown[]): PlacesChipId[] | "missing" | null`:
  - `[]` → `"missing"`;
  - non-string, unknown id, duplicate, or more than 6 → `null`;
  - else the ids in `PLACES_CHIP_IDS` order.
- `type ParsedProfileSave = { op: "create"; kind: ProfileKind; name: string; key: string; interests: PlacesChipId[] } | { op: "update"; id: string; name: string; key: string; interests: PlacesChipId[] }`.
- `parseProfileSave(input: { id: unknown; kind: unknown; name: unknown; interests: unknown[] }): ParsedProfileSave | { error: "name_invalid" | "interests_missing" | "invalid" }`. Order:
  1. `id` null or `""` and `kind` ∈ `PROFILE_KINDS` → create.
  2. `id` passes `z.uuid()` → update (kind ignored).
  3. Otherwise `invalid`.

  Then the name (`name_invalid`), then interests (`"missing"` → `interests_missing`, `null` → `invalid`).
- `type ProfileRow = { id: string; kind: ProfileKind; name: string; interests: PlacesChipId[] }`.
- `toProfileRow(raw: unknown): ProfileRow | null`: needs an object with string `id`, `kind` ∈ `PROFILE_KINDS`, string `name` and array `interests`. Interests are filtered to known chips in chip order; no known interest left → null.
- `sortProfiles(rows: readonly ProfileRow[]): ProfileRow[]`: a new array ordered by `a.name.toLowerCase().localeCompare(b.name.toLowerCase(), "en")`, then `a.name < b.name`, then `a.id < b.id`.
- `splitProfiles(rows) → { friends: ProfileRow[]; groups: ProfileRow[] }`, each sorted.
- `interestLabels(ids: readonly PlacesChipId[]): string`: labels joined with `", "`, in chip order. `profileLine(p: Pick<ProfileRow, "name" | "interests">): string` → `` `${p.name} · ${interestLabels(p.interests)}` ``.
- `type ProfileActionState = { kind: "idle" } | { kind: "saved" } | { kind: "deleted" } | { kind: "name_invalid" } | { kind: "name_taken" } | { kind: "interests_missing" } | { kind: "limit" } | { kind: "not_found" } | { kind: "failed" }`; `PROFILE_IDLE: ProfileActionState = { kind: "idle" }`.

## Files
- Create: `src/lib/core/profiles.ts`, `src/lib/core/profiles.test.ts`
- Modify: `src/lib/core/account.ts`, `src/lib/core/log-event.ts`

## Steps
1. Write `profiles.test.ts`; `npx vitest run src/lib/core/profiles.test.ts`; see it fail.
2. Implement; re-run; `npm run check`.

## Tests
`src/lib/core/profiles.test.ts`:
- "fixed values": `PROFILE_LIMITS` equals `{ friend: 20, group: 10 }`; `PROFILE_INTEREST_IDS` equals `["eat","drinks","coffee","games","parks","museums"]`; `PROFILES_PATH === "/account/profiles"`.
- "AT6 normalises spaces": `"  Sam   Lee  "` → `{ ok: true, name: "Sam Lee", key: "sam lee" }`.
- "AT6 length bounds": 30 × `"a"` ok; 31 × `"a"` not ok; `""` not ok; `"     "` not ok; `"🎳".repeat(30)` ok (code points); `"🎳".repeat(31)` not ok; a 201-char string not ok; non-strings (`null`, `5`, `{}`) not ok.
- "AT7 refuses contact-like and markup": not ok for each of `sam@x.io`, `www.sam`, `HTTP sam`, `Sam 0712345`, `<b>Sam</b>`, `Sam\tLee`, `Sam\nLee`, `Sam Lee`, `Sam ٠١٢٣٤٥٦` (7 Arabic-Indic digits).
- "AT7 accepts scripts and emoji": ok for `Sam 071234`, `Zoë`, `李雷`, `Sam & Jo`, `Mia 🎳`, `O'Brien-Smith.`, `Sam!`; `"Zoë"` normalises to the composed `"Zoë"`.
- "AT8 keys ignore case": `normaliseProfileName("Sam").key === normaliseProfileName("sam").key`; `"ZOË"` and `"zoë"` give the same key.
- "AT9 interests": `[]` → `"missing"`; `["eat","games"]` → `["eat","games"]`; `["games","eat"]` → `["eat","games"]`; `["eat","eat"]` → null; `["bowling"]` → null; 7 values → null; `[1]` → null.
- "parseProfileSave create": `{ id: "", kind: "friend", name: " Sam ", interests: ["eat"] }` → `{ op: "create", kind: "friend", name: "Sam", key: "sam", interests: ["eat"] }`; `id: null` behaves the same.
- "parseProfileSave update": a valid uuid with `kind: null` → op update with that id.
- "parseProfileSave refusals": `kind: "family"` with no id → `{ error: "invalid" }`; `id: "not-a-uuid"` → invalid; a bad name → `name_invalid`; a good name with `[]` → `interests_missing`; a good name with `["bowling"]` → invalid; a bad name with `[]` → `name_invalid` (name first).
- "AT5 sorts case-insensitively": names `zoe`, `Alex`, `mia` → `Alex, mia, zoe`; `Sam` and `sam` (both possible across kinds) keep a stable order by name then id.
- "split": mixed rows give friends and groups, each sorted.
- "AT4 row line": `profileLine({ name: "Sam", interests: ["games","eat"] })` is `"Sam · Eat, Games"`; `profileLine({ name: "Climbing crew", interests: ["parks"] })` is `"Climbing crew · Parks"`.
- "toProfileRow": a good row → the row; `kind: "x"` → null; interests `["eat","bowling"]` → `["eat"]`; `["bowling"]` → null; non-objects → null.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/profiles.test.ts` passes; `npm test` passes
- [ ] One commit on `feat/group-profiles`: `T03: Core profile rules and fixed values`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Selection mode and mix-in sets (PR 2). Any UI or db code.

## Notes / blocked reason
Added PROFILES_PATH to account.ts and the three log events. U+2028 and U+2029 are written as escapes in the regex.
