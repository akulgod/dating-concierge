# T12: Core mix-in rules and the solo-only setup reducer

Feature: group-profiles
Status: done
Model: sonnet
Depends on: T10
Covers: AT22 (step order and indicator), AT31 (refusals), AT35 (standard flow unchanged)

## Goal
A neutral, client-safe `src/lib/core/mix-in.ts` validates, encodes and merges unnamed interest sets. The setup reducer has a solo-only mode: no Who step, the steps counted as 4, and Back from When? returning to the occasion.

## Context to read first
- `CLAUDE.md` (`src/lib/core` rules; session code never names accounts, so this module must not mention accounts, friends or profiles)
- `src/lib/core/places.ts` (`PLACES_CHIP_IDS`), `src/lib/core/interests.ts` (style only; **don't import it**: session code may not)
- `src/lib/core/setup-flow.ts` + `setup-flow.test.ts`

## Design (copied from plan.md)
`src/lib/core/mix-in.ts` (imports only `./places`):
- `export const MIX_IN_FIELD = "mixIn";` `export const MIX_IN_MAX = 5;` `export const MIX_IN_SET_MAX = 6;`
- `encodeMixIn(set: readonly string[]): string`: the members that are `PLACES_CHIP_IDS`, in `PLACES_CHIP_IDS` order, joined with `","`.
- `parseMixIns(values: readonly unknown[], groupSize: number): PlacesChipId[][] | null`:
  - `values.length === 0` → `[]` (whatever the group size);
  - `groupSize !== 1` → null; `values.length > 5` → null;
  - each value must be a `string` with `length ≤ 64` matching `/^[a-z_]+(,[a-z_]+)*$/`. Split it on `,`; every part must be in `PLACES_CHIP_IDS`, parts must be distinct, with 1 to 6 parts. Any failure → null;
  - returns each set in `PLACES_CHIP_IDS` order.
- `storedMixIns(raw: unknown): PlacesChipId[][]`: `Array.isArray(raw)` with ≤ 5 elements, each an array of 1–6 distinct known chip ids (strings), → those sets in chip order. Anything else → `[]`.
- `mixInChips(own: readonly string[], sets: readonly (readonly string[])[]): string[]`: `own` followed by every set member not already present, in first-appearance order.

`src/lib/core/setup-flow.ts`:
- `FlowState` gains `soloOnly: boolean`.
- `initialFlow(prefill, today, opts: { soloOnly?: boolean } = {})`: when `opts.soloOnly`, it returns `who: { tile: "me", size: 1 }` and `soloOnly: true`, and ignores `prefill.groupSize`. Otherwise `soloOnly: false` and everything is as today.
- `setupReducer`:
  - `"occasion"` → `step: s.soloOnly ? 2 : next(s.step)`;
  - `"back"` at `s.step === 2 && s.soloOnly` → `{ ...s, step: 0 }`;
  - everything else unchanged (when → 3 or 4; back from 4 → 2 or 3; back from 3 → 2).
- `stepIndicator(step: number, soloOnly = false): string`: when `soloOnly`, `${[1, 1, 2, 3, 4][step]} of 4`; else `${step + 1} of ${SETUP_STEPS.length}` (unchanged).
- `setupFormFields` is unchanged (solo-only gives `groupSize: "1"` through `who`).

## Files
- Create: `src/lib/core/mix-in.ts`, `src/lib/core/mix-in.test.ts`
- Modify: `src/lib/core/setup-flow.ts`, `src/lib/core/setup-flow.test.ts`

## Steps
1. Write the tests; see them fail.
2. Implement; `npx vitest run src/lib/core/mix-in.test.ts src/lib/core/setup-flow.test.ts`; `npm run check`.

## Tests
`src/lib/core/mix-in.test.ts`:
- "encode": `encodeMixIn(["games","eat"])` → `"eat,games"`; `encodeMixIn(["parks"])` → `"parks"`.
- "none": `parseMixIns([], 1)` → `[]`; `parseMixIns([], 4)` → `[]`.
- "AT24 two sets": `parseMixIns(["eat,games", "parks"], 1)` → `[["eat","games"],["parks"]]`; `["games,eat"]` → `[["eat","games"]]`.
- "five sets of six": 5 × `"eat,drinks,coffee,games,parks,museums"` → 5 arrays of 6.
- "AT31 refusals" (each → null):
  - group size 2 with `["eat"]`; group size 6 with `["eat"]`;
  - 6 values;
  - `[""]`; `["eat,"]`; `[",eat"]`; `["eat,,games"]`;
  - a 7-member set (`eat,drinks,coffee,games,parks,museums,eat`); `["eat,eat"]`;
  - `["bowling"]`; `["Eat"]`; `["food-drink"]` (hyphen); `["eat games"]`;
  - a 65-char string; `[5]`; `[null]`; `[new Blob(["eat"])]` (a File-like value).
- "storedMixIns": `null` → `[]`; `[["eat"]]` → `[["eat"]]`; `[["games","eat"]]` → `[["eat","games"]]`; `[["bowling"]]` → `[]`; `"x"` → `[]`; 6 sets → `[]`; `[[]]` → `[]`.
- "mixInChips": `(["eat"], [["museums"]])` → `["eat","museums"]`; `(["eat","drinks","coffee"], [["eat","parks"],["parks"]])` → `["eat","drinks","coffee","parks"]`; `(["eat"], [])` → `["eat"]`.
- "neutral naming": the source of `mix-in.ts` contains none of `account`, `profile`, `friend` (case-insensitive) and no import of `./interests`.

`src/lib/core/setup-flow.test.ts` (add; every existing case stays unchanged):
- "solo-only starts as Just me": `initialFlow(undefined, "2026-11-28", { soloOnly: true })` has `soloOnly: true`, `who: { tile: "me", size: 1 }`, `step: 0`.
- "AT22 solo-only steps": occasion → step 2 (`"2 of 4"`); when block → step 3 (`"3 of 4"`); day → step 4 (`"4 of 4"`); step 0 shows `"1 of 4"`.
- "solo-only Not sure yet": when none → step 4, `"4 of 4"`; back → step 2.
- "solo-only back": back from 3 → 2; back from 2 → 0; back from 0 → 0.
- "solo-only form fields": after occasion, when and day, `setupFormFields` gives `groupSize: "1"`.
- "AT35 standard flow unchanged": `initialFlow(undefined, today)` has `soloOnly: false`; occasion → step 1 (`"2 of 5"`); `stepIndicator(1)` is `"2 of 5"`.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` passes
- [ ] One commit on `feat/group-profiles-plan`: `T12: Core mix-in rules and the solo-only setup reducer`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `SetupFlow` / `CreateForm` UI (T18). The create path (T14).

## Notes / blocked reason
Deviation: the existing "prefill" case in `setup-flow.test.ts` compares the whole state with `toEqual`, so it gained `soloOnly: false` (the only edit to an existing case).
