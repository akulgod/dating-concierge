# T02: Core interest rules and log events

Feature: my-interests
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT4, AT13, AT14, AT15, AT17, AT25 (pure parts)

## Goal
`src/lib/core/interests.ts` holds every pure rule of My interests: the id list, constants, input parsing, read filtering and the save notice. `LogEvent` gains the two fixed failure names.

## Context to read first
- `CLAUDE.md` (Stack: `src/lib/core/`; Next 16 gotchas: "use server" exports, logEvent)
- `.claude/features/my-interests/spec.md` R7, R9–R11, R13, R14, R22
- `src/lib/core/places.ts` (`PLACES_CHIP_IDS`, `PlacesChipId`)
- `src/lib/core/account.ts` (`PasswordSignInSchema`, a Zod schema in core. **Don't import `account.ts` here**: it imports `node:crypto`, and this module is loaded by a client component)
- `src/lib/core/account-client.ts` (`deleteFailureVisible`: the identity-based "dismissed" pattern)
- `src/lib/core/log-event.ts`

## Design (copied from plan.md)
`src/lib/core/interests.ts`: no Node imports. It imports only `zod` and `./places`.
```ts
export const INTEREST_IDS = PLACES_CHIP_IDS;            // ["eat","drinks","coffee","games","parks","museums"]
export type InterestId = PlacesChipId;
export const INTEREST_MAX = 6;
export const INTEREST_FIELD = "interest";               // form field, one per selected tile
export const INTERESTS_PATH = "/account/interests";
export type InterestsSaveState = { kind: "idle" } | { kind: "saved"; selected: InterestId[] } | { kind: "cleared" } | { kind: "failed" };
export const INTERESTS_IDLE: InterestsSaveState = { kind: "idle" };
export const InterestsInputSchema = z.array(z.enum(INTEREST_IDS)).max(INTEREST_MAX).refine((a) => new Set(a).size === a.length);
export function parseInterests(input: unknown): InterestId[] | null;
export function visibleInterests(stored: unknown): InterestId[];
export function saveNotice(state: InterestsSaveState, dismissed: InterestsSaveState): "saved" | "cleared" | "failed" | null;
```
- `parseInterests`: `InterestsInputSchema.safeParse(input)`. On failure → `null`. On success → `INTEREST_IDS.filter((id) => data.includes(id))` (canonical order). `[]` is valid.
- `visibleInterests(stored)`: `Array.isArray(stored) ? INTEREST_IDS.filter((id) => stored.includes(id)) : []`.
- `saveNotice(state, dismissed)`: `null` if `state === dismissed` (identity, not deep equality) or `state.kind === "idle"`; otherwise `state.kind`.
- Add a comment that `INTEREST_MAX` must equal `INTEREST_IDS.length` (a test pins it) and that any new id must not hint at health, religion, sexuality or politics (spec D2) and must match `^[a-z][a-z0-9_]{0,31}$` (the SQL shape check).

`src/lib/core/log-event.ts`: add `| "interests_load_failed" | "interests_save_failed"` to `LogEvent`, and extend the header comment: "My interests: never log the selection or auth user ids (my-interests R22)."

## Files
- Create: `src/lib/core/interests.ts`, `src/lib/core/interests.test.ts`
- Modify: `src/lib/core/log-event.ts`

## Steps
1. Write `src/lib/core/interests.test.ts` with the cases below. Run `npx vitest run src/lib/core/interests.test.ts` and watch it fail.
2. Implement `interests.ts` and the `LogEvent` change.
3. `npm run check`, `npm test`.

## Tests
File `src/lib/core/interests.test.ts`:
- "R7: the list is the six places chips": `INTEREST_IDS` deep-equals `["eat","drinks","coffee","games","parks","museums"]`, and `INTEREST_MAX === INTEREST_IDS.length`.
- "ids fit the SQL shape": every id matches `/^[a-z][a-z0-9_]{0,31}$/`.
- "AT4: one and all six": `parseInterests(["coffee"])` → `["coffee"]`; `parseInterests([...INTEREST_IDS])` → all six.
- "canonical order": `parseInterests(["games","eat","coffee"])` → `["eat","coffee","games"]`.
- "R10: empty is valid": `parseInterests([])` → `[]`.
- "AT13: rejects …", each → `null`:
  - 7 values (`[...INTEREST_IDS, "eat"]`);
  - a duplicate (`["eat","eat"]`);
  - an unknown value (`["nightclubs"]`);
  - a classic category (`["food-drink"]`);
  - wrong case (`["Eat"]`);
  - padded (`[" eat"]`);
  - an over-long string (`["e".repeat(10_000)]`);
  - non-strings (`[1]`, `[null]`, `[{}]`);
  - a `File` (`[new File(["x"], "eat")]`);
  - non-lists (`"eat"`, `null`, `undefined`, `{ 0: "eat" }`, `42`);
  - a mixed valid/invalid list (`["eat","nightclubs"]`).
- "AT14: retired values hidden": `visibleInterests(["eat","nightclubs","coffee"])` → `["eat","coffee"]`; `visibleInterests(["parks","eat","eat"])` → `["eat","parks"]`; `visibleInterests(null)`, `visibleInterests("eat")` and `visibleInterests({})` → `[]`.
- "saveNotice":
  - idle → `null`;
  - `{kind:"saved",selected:["eat"]}` with `dismissed = INTERESTS_IDLE` → `"saved"`;
  - cleared → `"cleared"`;
  - failed → `"failed"`;
  - the same object as `dismissed` → `null` (AT15/AT17: a toggle hides it);
  - a **new** failed object after a dismissed failed one → `"failed"` (a second failure shows again).
- "client-safe": read the source of `src/lib/core/interests.ts` with `readFileSync` and assert it contains neither `node:` nor `@/lib/core/account"` nor `server-only`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/interests.test.ts` and `npm test` pass
- [ ] One commit on `feat/my-interests`: `T02: Core interest rules and log events`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Flows, db, UI (T04–T06).
- Moving the tile emoji into core. They stay in the form files (picks copy convention); T06 adds a parity test.

## Notes / blocked reason
