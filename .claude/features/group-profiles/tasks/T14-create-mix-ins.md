# T14: Create path accepts mix-ins

Feature: group-profiles
Status: todo
Model: sonnet
Depends on: T11, T12
Covers: AT24 (stored), AT31, AT32, AT35 (create input unchanged), AT36

## Goal
`createSession` accepts up to 5 interest sets (chip ids only) with a group size of 1, validates them before any Google call, and stores them unnamed in `sessions.mix_in`. Sessions without sets are created exactly as today.

## Context to read first
- `CLAUDE.md` ("Setup answers never go in a URL"; "`createSession` rejects invalid answers with `parseSetup` before any Google call and logs nothing for them"; "`\"use server\"` files may only export async functions"; flows free of `server-only`)
- `src/app/actions.ts` (`createSession`), `src/lib/flows/create-session.ts` + `create-session.test.ts` (its fakes), `src/lib/db/create-session.ts` (`insertSession`)
- `src/lib/core/mix-in.ts` (T12)

## Design (copied from plan.md)
- `handleCreateSession` input gains `mixIn?: unknown`. Right after `if (!setup) return { ok: false, error: "failed" };`:
  ```ts
  const mixIns = parseMixIns(Array.isArray(input.mixIn) ? input.mixIn : input.mixIn == null ? [] : [input.mixIn], setup.groupSize);
  if (mixIns === null) return { ok: false, error: "failed" };
  ```
  Nothing is logged, and it runs before any area resolution (no Google call).
- `CreateSessionDeps.insertSession` row type becomes `{ code: string; area: AreaToStore | null; setup: SetupAnswers; mixIns: PlacesChipId[][] | null }`. Pass `mixIns: mixIns.length > 0 ? mixIns : null`.
- `src/lib/db/create-session.ts`: `insertSession` destructures `mixIns` and adds `...(row.mixIns ? { mix_in: row.mixIns } : {})` as the last spread of `insert`. Everything else is unchanged.
- `src/app/actions.ts`: add `mixIn: formData.getAll(MIX_IN_FIELD),` to the input object, with `import { MIX_IN_FIELD } from "@/lib/core/mix-in";`. Update the doc comment: "Optional unnamed interest sets (chip ids) for a solo session are validated with the setup answers."
- The `fromCode` (Swipe again) path accepts mix-ins too (harmless). Friends & groups never sends `fromCode`.
- No change to error copy: invalid sets → `"Something went wrong. Try again?"`. The form keeps the answers, because the client flow state is untouched.

## Files
- Modify: `src/lib/flows/create-session.ts`, `src/lib/flows/create-session.test.ts`, `src/lib/db/create-session.ts`, `src/app/actions.ts`

## Steps
1. Write the tests; see them fail.
2. Implement; `npx vitest run src/lib/flows/create-session.test.ts src/app/create-copy.test.ts src/lib/setup-privacy.test.ts src/app/accounts-separation.test.ts`; `npm run check`.

## Tests
`src/lib/flows/create-session.test.ts` (new describe "mix-ins"; use the file's existing fakes and a valid Just-me setup `{ occasion, when: "none", groupSize: "1", … }`):
- "AT24 stores mix-ins": `mixIn: ["eat,games", "parks"]`, a resolvable area → `ok: true`; `insertSession` received `mixIns: [["eat","games"],["parks"]]`; area resolved once.
- "AT35 no mix-ins: insert unchanged": `mixIn: []` and `mixIn` absent each give an `insertSession` row deep-equal to `{ code, area, setup, mixIns: null }`, with `setup` the same as before this change. The existing cases still pass with only `mixIns: null` added to their expected rows.
- "AT31 invalid mix-ins touch nothing", each of:
  - `groupSize: "2"` with `["eat"]`;
  - six sets;
  - `[""]`, `["eat,eat"]`, `["bowling"]`;
  - a 7-chip set.

  Each gives `{ ok: false, error: "failed" }`, and `resolveArea`, `resolveAreaById`, `insertSession`, `insertCreator` and `newToken` were not called, and the log fake is empty.
- "AT32 mix-ins need no account": the flow's deps have no auth member (a type-level fact); a valid single set with a signed-out-like call (no extra deps) creates the session. Assert ok and `mixIns: [["museums"]]`.
- "AT36 failures with mix-ins log only session_create_failed": with a valid set, `insertCreator` throws → `failed`; the log is exactly `["session_create_failed"]`, and `JSON.stringify(logged)` contains no chip id. `insertSession` always returning `code_taken` → same log.
- "a lone string mixIn is one set": `mixIn: "eat"` (not an array) → `mixIns: [["eat"]]`.

Source checks (add to `src/app/create-copy.test.ts`, or a new `src/app/create-mix-in.test.ts` if that file is copy-only):
- `src/app/actions.ts` contains `mixIn: formData.getAll(MIX_IN_FIELD)` and imports from `@/lib/core/mix-in`; it contains none of `core/profiles`, `friends-plan`, `@/lib/auth`.
- `src/lib/db/create-session.ts` contains `...(row.mixIns ? { mix_in: row.mixIns } : {})` (or the destructured equivalent `...(mixIns ? { mix_in: mixIns } : {})`).

Manual (with T19, for the PR): M16 (a hand-edited `mixIn` shows the generic error, creates no row, logs nothing) and M18 (a create from `/` has no `mixIn` field).

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` passes
- [ ] One commit on `feat/group-profiles-plan`: `T14: Create path accepts mix-ins`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Reading or erasing the sets (T15, T16). Any UI (T18).

## Notes / blocked reason
