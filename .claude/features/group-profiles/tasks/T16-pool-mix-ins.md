# T16: Pool build counts the mix-ins as people

Feature: group-profiles
Status: todo
Model: sonnet
Depends on: T11, T12
Covers: AT24 (searches from 3 people), AT26, AT35 (pool inputs without sets unchanged)

## Goal
In a places session with a resolved area, the pool is planned, ranked and fairness-balanced from the creator plus each mix-in set as a separate person with chips only (no free text, no query). Sessions without sets build exactly as today.

## Context to read first
- `CLAUDE.md` (Places sessions; "Free text and the model-written query are read only by the pool build and the submit flow"; Google never receives raw text; OpenAI ranking labelled person 1 to N)
- `src/lib/flows/build-pool.ts` + `build-pool.test.ts` (the N-people describe, fakes for search and rank), `src/lib/db/pool.ts` (`getPoolBuildInputs`)
- `src/lib/core/place-search.ts` (`planGroupSearches`), `src/lib/core/pool.ts` (`labelOrder`, `selectPool`), `src/lib/llm/rank.ts` (`RankPerson`)
- `src/lib/core/mix-in.ts` (`storedMixIns`; T12), `src/lib/setup-privacy.test.ts` (these files must not mention setup answers)

## Design (copied from plan.md)
- `src/lib/flows/build-pool.ts`:
  ```ts
  /** Each unnamed interest set of a solo session counts as one more person, with chips only. */
  export function withMixInPeople(people: PoolPerson[], sets: readonly (readonly string[])[]): PoolPerson[] {
    if (sets.length === 0) return people;
    return [...people, ...sets.map((chips, i) => ({ key: `mix-${i + 1}`, chips: [...chips], freeText: null, query: null }))];
  }
  ```
  `buildPool` itself is unchanged.
- `src/lib/db/pool.ts` `getPoolBuildInputs`: add `mix_in` to the sessions `select`, and return `{ bounds, people: withMixInPeople(people, storedMixIns(row.mix_in)) }`. The participant count check (`participants.length !== row.group_size`) is unchanged.
- The keys `mix-1…` never leave the server: rank labels come from `labelOrder`, and searches carry kinds and bounds only.

## Files
- Modify: `src/lib/flows/build-pool.ts`, `src/lib/flows/build-pool.test.ts`, `src/lib/db/pool.ts`

## Steps
1. Write the tests; see them fail.
2. Implement; `npx vitest run src/lib/flows/build-pool.test.ts src/lib/setup-privacy.test.ts src/app/places-privacy.test.ts`; `npm run check`.

## Tests
`src/lib/flows/build-pool.test.ts` (new describe "mix-in people"; reuse the file's fakes `places(…)`, search and rank recorders):
- "AT35 no mix-ins: same people": `withMixInPeople(people, [])` returns the same array (`toBe(people)`).
- "appends chips-only people": `withMixInPeople([creator], [["eat","games"],["parks"]])` → 3 people, the last two `{ key: "mix-1", chips: ["eat","games"], freeText: null, query: null }` and `{ key: "mix-2", chips: ["parks"], freeText: null, query: null }`.
- "AT24 mix-ins plan as extra people": `buildPool` with `loadInputs` returning bounds and `withMixInPeople([creator with chips ["coffee","museums"], freeText "quiet", query "quiet cafe"], [["eat","games"],["parks"]])`. Assert:
  - the search fake's requests equal what `planGroupSearches` plans for those 3 people (`toTextSearch` of each planned search); there are ≤ 3 of them;
  - at least one request is a kind search for a chip only a set picked (`restaurant` / `park` / a games kind), as the plan dictates; compute the expectation from `planGroupSearches` rather than hard-coding.
- "AT26 ranking sees person 1 to 3, chips only": in the same build, the rank fake receives exactly 3 people, labelled `person 1`, `person 2`, `person 3`. The creator's entry has `text: "quiet"`; the two set entries have `text: null` and chips `["Eat","Games"]` / `["Parks"]` (labels). `JSON.stringify` of every rank and search argument contains no `mix-1` / `mix-2`.
- "fairness counts the sets": the built pool's cards come from `selectPool(candidates, valid, sessionId, ["<creator id>","mix-1","mix-2"])` (assert `saveBuilt` received the same cards as computing it directly).
- "five sets make six people": 1 creator + 5 sets → rank receives `person 1`…`person 6`, and ≤ 3 searches.
- The existing pair, solo and N-people cases pass unchanged.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` passes
- [ ] One commit on `feat/group-profiles-plan`: `T16: Pool build counts the mix-ins as people`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Erasing the sets (done in SQL by `decide_pool_*`, T11). The per-person OpenAI call (unchanged; sets never reach it).

## Notes / blocked reason
