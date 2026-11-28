# T13: Core Plan for friends selection

Feature: group-profiles
Status: todo
Model: sonnet
Depends on: T12
Covers: AT20, AT21, AT25 (chip ids only), AT30

## Goal
A pure, client-safe reducer drives Plan for friends: list, select (at most 5), setup, with Back keeping the selection. `toMixInSets` turns the selected profiles into chip-id arrays only, fixed at the moment of "Next".

## Context to read first
- `CLAUDE.md` (`src/lib/core` rules; "Guard rapid client input with refs, not state": the reducer must be idempotent)
- `src/lib/core/profiles.ts` (`ProfileRow`, `splitProfiles`; T03), `src/lib/core/mix-in.ts` (`MIX_IN_MAX`; T12)

## Design (copied from plan.md)
`src/lib/core/friends-plan.ts` (imports only `./profiles`, `./mix-in`, `./places`; account side, so session code never imports it):
```ts
export type PlanState =
  | { mode: "list" }
  | { mode: "select"; selected: string[]; full: boolean }
  | { mode: "setup"; selected: string[]; sets: PlacesChipId[][] };
export type PlanAction =
  | { type: "start" } | { type: "toggle"; id: string } | { type: "cancel" }
  | { type: "next"; profiles: readonly ProfileRow[] } | { type: "back" } | { type: "reset" };
export const PLAN_LIST: PlanState = { mode: "list" };
export function planReducer(s: PlanState, a: PlanAction): PlanState
export function toMixInSets(selected: readonly string[], profiles: readonly ProfileRow[]): PlacesChipId[][]
export function showPlanButton(profiles: readonly ProfileRow[]): boolean   // profiles.length > 0
```
Reducer rules (any action not listed for a mode returns `s` unchanged, the same object):
- list + `start` → `{ mode: "select", selected: [], full: false }`.
- select + `toggle id`:
  - a selected id is removed;
  - an unselected id is added only when fewer than `MIX_IN_MAX` (5) are selected;
  - a sixth attempt leaves the selection unchanged;
  - after any toggle, `full = selected.length === MIX_IN_MAX`, so "Up to 5 at a time." shows while 5 are selected and the other rows are disabled.
- select + `cancel` → `PLAN_LIST`.
- select + `next profiles` → when `selected.length === 0`, `s` unchanged. Else `{ mode: "setup", selected, sets: toMixInSets(selected, profiles) }`.
- setup + `back` → `{ mode: "select", selected: s.selected, full: s.selected.length === 5 }`.
- any + `reset` → `PLAN_LIST`.

`toMixInSets`:
- order: `splitProfiles(profiles)` friends then groups (the R11 list order), keeping only ids in `selected`;
- an id not in `profiles` (deleted meanwhile) is skipped;
- each output is `[...p.interests]`: a new array of chip ids, no other fields.

## Files
- Create: `src/lib/core/friends-plan.ts`, `src/lib/core/friends-plan.test.ts`

## Steps
1. Write the tests; see them fail.
2. Implement; `npx vitest run src/lib/core/friends-plan.test.ts`; `npm run check`.

## Tests
`src/lib/core/friends-plan.test.ts`. Fixture profiles: friend Sam `["eat"]`, friend Alex `["games","parks"]`, group Climbing crew `["parks"]`, plus three more friends to reach 6.
- "AT20 start": list + start → select with `[]`, `full: false`.
- "AT20 button only with profiles": `showPlanButton([])` false; with one profile true.
- "toggle": select Sam, then Alex → `[sam, alex]`; toggling Sam again → `[alex]`.
- "AT21 five max": selecting 5 gives `full: true`; a sixth toggle leaves the 5 and `full: true`; unselecting one gives `full: false` with 4.
- "AT21 next disabled at zero": select + `next` with `[]` returns the same object (`toBe`).
- "AT21 cancel": select + cancel → `{ mode: "list" }`.
- "AT22 back keeps the selection": select Sam and Climbing crew, next, back → select with the same two ids.
- "AT25 sets are chip ids only": for Sam + Climbing crew, `sets` deep-equals `[["eat"],["parks"]]`; `JSON.stringify(state.sets)` contains neither `"Sam"` nor `"Climbing"` nor any profile id; each element is an array of strings in `PLACES_CHIP_IDS`.
- "list order, not tap order": tapping Climbing crew then Alex then Sam gives sets in friends-sorted-then-groups order: Alex, Sam, Climbing crew → `[["games","parks"],["eat"],["parks"]]`.
- "AT30 fixed at next": after `next` with Sam `["eat"]`, a new `profiles` array where Sam is `["parks"]` (or Sam is removed) doesn't change `state.sets` (the reducer is never given it again; assert the state object's sets still equal `[["eat"]]` after the "edit").
- "deleted before next is skipped": `toMixInSets([samId, "gone"], profiles)` → `[["eat"]]`.
- "fresh arrays": mutating the output doesn't change `profiles[0].interests`.
- "reset": from setup → list.
- "unknown actions in a mode return the same state": list + toggle, list + next, setup + toggle → `toBe(s)`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/friends-plan.test.ts` passes; `npm test` passes
- [ ] One commit on `feat/group-profiles-plan`: `T13: Core Plan for friends selection`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The screen (T19).

## Notes / blocked reason
