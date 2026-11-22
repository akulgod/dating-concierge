# T07: Create validates and stores the setup (server)

Feature: plan-setup (PR 1)
Status: done
Model: sonnet
Depends on: T01, T02, T04, T06
Covers: AT1 (server), AT7, AT8, AT56 (server), AT57 (area part), AT62, AT67

## Goal
`createSession` requires valid setup answers before it does anything else, stores them on the new session, and on Swipe again reuses the stored area only when the area text is unchanged.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: never log errors or user text, only `logEvent`; `redirect` outside try/catch)
- `.claude/features/plan-setup/spec.md`: R6, R7, R37, R39, R44
- `src/lib/flows/create-session.ts` and `src/lib/flows/create-session.test.ts` (the existing helper `setup()`, `okArea`, `loggedEvents`)
- `src/app/actions.ts` (`createSession`), `src/lib/db/create-session.ts` (`insertSession`)
- `src/lib/core/setup.ts` (`parseSetup`, `SetupAnswers`), `src/lib/core/text-checks.ts` (`parseArea`), `src/lib/core/place-search.ts` (`canCopyBounds`)
- **PR #12 (merged first, user decision 2026-11-21):** `handleCreateSession` already takes `placeId` and `resolveAreaById`, and its test has a `describe("picked place ID")` block. The typed path below is PR #12's existing text-or-ID logic, unchanged. The `placeId` tests gain the default setup fields and nothing else. Confirm the branch is rebased on `main` before starting.

## Design (copied from plan.md)
- `handleCreateSession(deps, input)`:
  - **input** `{ area, fromCode, occasion, when, timeStart, timeEnd, groupSize }`, all `unknown`, plus PR #12's `placeId`.
  - `deps.insertSession` takes `{ code: string; area: AreaToStore | null; setup: SetupAnswers }`.
  - Steps:
    1. `const setup = parseSetup({ occasion, when, timeStart, timeEnd, groupSize })`. If null, `return { ok: false, error: "failed" }` **before calling any dependency**: no `resolveArea`, `loadResultsSession`, `getAreaForCopy`, `insertSession` or `log` (R6, AT8, AT62). Put this inside the existing outer try so nothing throws out.
    2. If `fromCode` is present (not null or undefined):
       1. Validate it with `FromCodeSchema`, else `failed`.
       2. `old = await deps.loadResultsSession(code)`, else `failed`.
       3. `stored = await deps.getAreaForCopy(old.sessionId)`, `p = parseArea(field)`, where `field` is the `area` input after `AreaFieldSchema` (a non-string → `area_invalid`, as on the landing path).
       4. If `stored && p.ok && p.area === stored.text` → **copy path**, exactly today's: copy the bounds when `stored.bounds && canCopyBounds(stored.boundsAt, now)`, else re-resolve `stored.text` with today's logging.
       5. Otherwise → **typed path**.
    3. Without `fromCode` → **typed path**: today's non-fromCode branch, unchanged (`area_empty`, `area_invalid`, lookup failures → curated, `area_not_found`, `area_too_precise`). This includes PR #12's `placeId` handling. Extract it into a local function `resolveTyped(field, placeId)` so both callers share it. An edited area on Swipe again with a picked suggestion therefore resolves by ID, exactly as on the landing page.
    4. `insertSession({ code, area, setup })` with today's retry, `insertCreator`, cleanup and logging.
  - Today's behaviour "fromCode with no stored area → curated session without asking" is gone. The Where field is now always posted, and an empty one gives `area_empty` like the landing page.
- `createSession` action (`src/app/actions.ts`): pass `occasion: formData.get("occasion")`, `when: formData.get("when")`, `timeStart: formData.get("timeStart")`, `timeEnd: formData.get("timeEnd")` and `groupSize: formData.get("groupSize")`, along with today's `area` and `fromCode`. The `ERROR_COPY` map is unchanged, so setup errors show today's `failed` string, "Something went wrong. Try again?" (plan P7). Update the doc comment.
- `insertSession` (`src/lib/db/create-session.ts`): add `occasion: setup.occasion` and, when `setup.time` is set, `time_block: setup.time.block`, `time_start: setup.time.start` and `time_end: setup.time.end`. When it's null, leave them unset (null).

## Files
- Modify: `src/lib/flows/create-session.ts`
- Modify: `src/lib/flows/create-session.test.ts`
- Modify: `src/app/actions.ts`
- Modify: `src/lib/db/create-session.ts`

## Steps
1. Extend the test helper so the default input includes valid setup fields: `occasion: "birthday"`, `when: "night"`, `timeStart: null`, `timeEnd: null`, `groupSize: null`. Every existing `toHaveBeenCalledWith({ code, area })` expectation gains `setup: { occasion: "birthday", time: { block: "night", start: 1140, end: 60 } }`. No other existing expectation changes, except for the fromCode tests described below.
2. Adjust the existing `describe("Swipe again")` tests to the new rule, "the area is reused only when the posted text equals the stored text":
   - "AT40: copies a fresh area", the three "AT57: …" tests and "AT57: re-lookup fails …" post `"Koregaon Park, Pune"` (the stored text) instead of `"Other"` / `null`. Keep their expectations, plus the `setup` key.
   - "AT40: no stored area" posts `""` and now expects `{ ok: false, error: "area_empty" }` with no lookup. R37 replaces today's "curated without asking". Add a sibling case: posting `"Pune"` with no stored area resolves `"Pune"` once via `resolveArea`.
   - "refused" stays as it is.
   - Extend the `run` helper (`run(deps, area, fromCode?, setupOverrides?)`) so it spreads the default setup fields into the input.
3. Add the new tests below and watch them fail. Then implement.
4. Run `npx vitest run src/lib/flows/create-session.test.ts`, `npm test` and `npm run check`.

## Tests
`src/lib/flows/create-session.test.ts` (add):
- "AT1: stores occasion and time": default input with `area: "Pune"` → `insertSession` is called with `setup: { occasion: "birthday", time: { block: "night", start: 1140, end: 60 } }`, and the result is `ok`.
- "AT7: not sure yet": `when: "none"` → `setup.time === null`.
- "custom window": `when: "custom", timeStart: "1260", timeEnd: "120"` → `time: { block: "custom", start: 1260, end: 120 }`.
- "AT8: invalid setup touches nothing". For each of these, expect `{ ok: false, error: "failed" }`, and that `resolveArea`, `loadResultsSession`, `getAreaForCopy`, `insertSession` and `log` were **not** called:
  - `occasion: "wedding"`;
  - `occasion: null`;
  - `when: "custom", timeStart: "420", timeEnd: "1170"` (12.5 h);
  - `when: "custom", timeStart: "1140", timeEnd: "1140"`;
  - `when: "lunch"`;
  - `occasion: new Blob(["x"])`;
  - the same with `fromCode: "AbcdEfgh1234"`, which also proves the check runs before the fromCode path.
- "AT67: any group size is rejected in PR 1": `groupSize: "2"`, then `""`, then `"4"` → `failed`, with nothing called.
- "AT56: Swipe again with the unchanged area copies it":
  - `fromCode` valid, `getAreaForCopy` → `{ text: "Pune", placeId: "ChIJpune", bounds: B, boundsAt: <NOW − 1 day> }`, `area: " Pune "`;
  - expected: `resolveArea` not called, and `insertSession` gets `area: { text: "Pune", placeId: "ChIJpune", bounds: B, boundsAt: <same> }` and the posted setup;
  - expected: `log` not called.
- "AT56: unchanged area with stale bounds re-resolves the stored text": `boundsAt` is 21 days old → `resolveArea` is called once with `"Pune"`.
- "AT57: edited area is resolved fresh":
  - stored "Pune", `area: "Mumbai"` → `resolveArea` is called exactly once, with `"Mumbai"`;
  - `insertSession` gets the resolved Mumbai area;
  - if `classifyArea` gives `too_precise` → `{ ok: false, error: "area_too_precise" }`, as on landing.
- "Swipe again, no stored area, empty field": `getAreaForCopy` → null, `area: ""` → `area_empty`, with no lookup.
- "Swipe again, not on results": `loadResultsSession` → null → `failed`, with no lookup and no insert (existing behaviour, now with setup fields).
- "AT62: logs carry no answers": across all the tests above, every `log` call argument is one of the fixed `LogEvent` strings, and `JSON.stringify(log.mock.calls)` contains none of `birthday`, `night`, `1260`, `Pune` or `Mumbai`.

Manual (for the PR): M5 (in T04) and M9 (in T06) now pass end to end.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/create-session.test.ts` passes, including PR #12's "picked place ID" tests
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T07: create validates and stores the setup`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Accepting a group size (PR 2, T16). New log event names.

## Notes / blocked reason
Implemented as designed. Notes:
- `resolveTyped(field, placeId)` is a local closure in `handleCreateSession` shared by the landing and Swipe-again-edited paths.
- On the fromCode path the `area` field is Zod-checked (non-string gives `area_invalid`) before comparing with the stored text.
- The existing "Swipe again ignores placeId" test now posts the unchanged text "Pune" (it needs a field).
- No DB migration (columns came with T02), so `db:test` was not needed.
