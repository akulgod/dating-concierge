# T16: Create accepts a group size (server)

Feature: plan-setup (PR 2)
Status: done
Model: sonnet
Depends on: T09
Covers: AT8 (group size cases), AT57 (N = 6 part), AT59 (unchanged), summary line with N

## Goal
The setup answers carry a group size of 1 to 6. It's validated on create, stored in `sessions.group_size`, pre-filled on Swipe again, and used by the summary line. Until T17 adds the Who step, an absent `groupSize` still means 2, so the landing page keeps working.

## Context to read first
- `.claude/features/plan-setup/spec.md`: R4, R6, R8, R37, R44 (PR 2 half)
- `src/lib/core/setup.ts`, `setup.test.ts` (PR 1), `src/lib/flows/create-session.ts` and its test (PR 1, T07), `src/lib/db/create-session.ts`
- `src/lib/db/sessions.ts` (`SessionRow.groupSize`, T09), `src/app/s/[code]/page.tsx` (`summaryLine(state.session.setup, 2)`, `prefillFrom(...)`)

## Design (copied from plan.md)
- `setup.ts`:
  - `SetupAnswers = { occasion; time; groupSize: number }`.
  - `parseSetup`: `groupSize` that is `null` → **2 (temporary; T17 makes it required)**; a string matching `/^[1-6]$/` → `Number(…)`; anything else (`"0"`, `"7"`, `"2.5"`, `""`, `"abc"`, a File) → null.
  - `summaryLine(setup, groupSize)` keeps its signature, so callers pass `state.session.groupSize`.
  - `SetupPrefill` gains `groupSize: number | null`. `prefillFrom({ setup, areaText, groupSize })`: `setup === null` → `groupSize: null` (pre-deploy: only Where is pre-filled); otherwise the stored `groupSize`.
- `SessionRow.setup` stays `{ occasion, time }`. `group_size` is read into `SessionRow.groupSize` (T09). `SetupAnswers.groupSize` is the create-time value.
- `create-session.ts`: no logic change. `setup` (now with `groupSize`) is passed to `insertSession`.
- `db/create-session.ts` `insertSession`: add `group_size: setup.groupSize`.
- `page.tsx`:
  - `summaryLine(state.session.setup, state.session.groupSize)`;
  - `prefillFrom({ setup: state.session.setup, areaText: state.session.areaText, groupSize: state.session.groupSize })`;
  - the summary-line source test from T05 is updated to the new call.
- `setup-flow.ts`: `initialFlow` ignores `prefill.groupSize` for now (T17 reads it).

## Files
- Modify: `src/lib/core/setup.ts`, `src/lib/core/setup.test.ts`
- Modify: `src/lib/flows/create-session.test.ts`, `src/lib/db/create-session.ts`
- Modify: `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/setup-summary.test.ts`, and `src/app/setup/setup-copy.test.ts` (the `prefillFrom(` string)

## Steps
1. Replace the PR 1 test "AT67: PR 1 rejects any group size" with the cases below. That rule was the PR 1 slice (R44); PR 2 supersedes it.
2. Implement, then `npm test` and `npm run check`.

## Tests
`setup.test.ts`:
- "group size: absent means 2 (until T17)": a valid input with `groupSize: null` → `groupSize 2`.
- "group size: 1 to 6": `"1"` … `"6"` → 1 … 6.
- "AT8: bad group sizes": `"0"`, `"7"`, `"2.5"`, `""`, `" 3"`, `"abc"` and `new Blob(["3"])` → `null`.
- "summary with N": `summaryLine({ occasion: "birthday", time: night }, 4)` stays "🎂 Birthday · 4 people · 7 PM – 1 AM" (unchanged from T01). Solo → "Just you".
- "AT59: pre-fill group size": a pre-deploy session → `groupSize: null`; a stored 4 → 4.

`create-session.test.ts`:
- "stores the group size": `groupSize: "6"` → `insertSession` called with `setup.groupSize === 6`.
- "AT8: bad group sizes create nothing": `"0"`, `"7"` and `"2.5"` → `{ ok: false, error: "failed" }`, with no lookup, insert or log.
- "AT57: edited area and N = 6": Swipe again with stored "Pune", `area: "Mumbai"` and `groupSize: "6"` → exactly one `resolveArea("Mumbai")`, and the insert has `groupSize 6` and the Mumbai area.
- The default helper input gains `groupSize: null` → `setup.groupSize === 2` in the existing `toHaveBeenCalledWith` expectations.

`setup-summary.test.ts` / `setup-copy.test.ts`: the string assertions move to `summaryLine(state.session.setup, state.session.groupSize)` and the three-field `prefillFrom({ … groupSize: state.session.groupSize })`.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T16: create accepts a group size`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The Who's coming screen and making the field required (T17).

## Notes / blocked reason
Done. Deviations: added `StoredSetup` type (`{ occasion, time }`) in `setup.ts` so `SessionRow.setup`, `summaryLine` and `prefillFrom` keep the stored shape while `SetupAnswers` gains `groupSize`; `src/lib/db/sessions.ts` changed to that type. `src/lib/core/setup-flow.test.ts` touched (type-only: `groupSize: null` in prefill fixtures). `setup-copy.test.ts` AT56 now matches the three fields separately.
