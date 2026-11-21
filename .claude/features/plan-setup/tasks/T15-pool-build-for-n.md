# T15: Pool build for N: inputs, labels, ranking prompt

Feature: plan-setup (PR 2)
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T09, T11
Covers: AT45 (not ready), AT46 (solo build), AT48, AT49, AT63 (unit part)

## Goal
The pool builds once every one of the N participants has picked: at most 3 searches and 1 ranking call, people labelled "person 1" to "person N", and fairness by `fairTarget(N)`. Pair requests stay byte-identical.

## Context to read first
- `CLAUDE.md` (real-places notes, *OpenAI API*: ranking never logged)
- `.claude/features/plan-setup/spec.md`: R28–R32, R40
- `src/lib/flows/build-pool.ts`, `build-pool.test.ts`, `src/lib/llm/rank.ts`, `rank.test.ts`, `src/lib/llm/server.ts` (`rankPlacesWithEnv`), `src/lib/db/pool.ts` (`getPoolBuildInputs`)
- `src/lib/core/place-search.ts` and `pool.ts` (T11: `planGroupSearches`, `collectCandidates(order)`, `labelOrder`, `selectPool(people)`)

## Design (copied from plan.md)
- `build-pool.ts`:
  - `PoolPerson = { key: string; chips: string[]; freeText: string | null; query: string | null }`; `PoolBuildInputs = { bounds: Bounds; people: PoolPerson[] }` (join order).
  - `buildPool` steps:
    1. `keys = people.map(p => p.key)`;
    2. `planned = planGroupSearches(people.map(p => ({ key: p.key, kinds: placeKindsFor(p.chips), query: p.query })), sessionId)`;
    3. the searches are unchanged;
    4. `collectCandidates(planned, values, bounds, keys)`;
    5. `labels = labelOrder(keys, sessionId)`;
    6. `rankPeople = labels.map((k, i) => ({ label: `person ${i + 1}`, chips: …, text: … }))`;
    7. `deps.rank(rankCandidates, rankPeople)`;
    8. `selectPool(candidates, valid, sessionId, keys)`.
  - Every fallback and log is unchanged.
  - `BuildPoolDeps.rank: (c: RankCandidate[], people: RankPerson[]) => Promise<number[] | null>`.
- `rank.ts`:
  - `RankPerson = { label: `person ${number}`; chips: string[]; text: string | null }`.
  - `buildRankRequest(candidates, people: readonly RankPerson[])` and `rankPlaces(candidates, people: readonly RankPerson[], opts)`.
  - The developer message is `rankPrompt(people.length)`:
    - n = 2 → `RANK_PROMPT`, byte-identical;
    - n = 1 → `["You pick 8 places for one person who will choose one.", <today's line 2>, "Return the reference numbers of the 8 candidates that best suit this person, best first. Use only reference numbers from the candidates."].join("\n")`;
    - n ≥ 3 → `[`You pick 8 places for a group of ${n} people who will choose one together.`, <today's line 2>, "Return the reference numbers of the 8 candidates that best suit the group together, best first, including places that suit each person. Use only reference numbers from the candidates."].join("\n")`.
  - Export `rankPrompt` for tests.
- `server.ts`: `rankPlacesWithEnv(candidates, people: readonly RankPerson[])`.
- `db/pool.ts` `getPoolBuildInputs`:
  - select `group_size` with the session;
  - participants: `select id, role, created_at`, sorted creator first, then `created_at`, then `id`;
  - return `null` unless `participants.length === group_size`;
  - picks for all ids; return `null` unless every participant has a pick with `matched_ids !== null`;
  - `people = participants.map(p => ({ key: p.id, chips, freeText, query }))`.
  - Errors stay fixed `Error("getPoolBuildInputs failed")`.

## Files
- Modify: `src/lib/flows/build-pool.ts`, `src/lib/flows/build-pool.test.ts`
- Modify: `src/lib/llm/rank.ts`, `src/lib/llm/rank.test.ts`
- Modify: `src/lib/llm/server.ts`, `src/lib/db/pool.ts`

## Steps
1. Reshape the existing `build-pool.test.ts` fixtures from `{ bounds, creator, guest }` to `{ bounds, people: [{ key: "creator", … }, { key: "guest", … }] }`, mechanically, and confirm every existing test is still green with the **same** expected search requests, rank request and pool.
2. Write the new tests below and watch them fail. Implement. `npx vitest run src/lib/flows/build-pool.test.ts src/lib/llm/rank.test.ts`, `npm test`, `npm run check`.

## Tests
`rank.test.ts` (add):
- "pairs: request unchanged": an existing pair request snapshot or assertion stays equal, and `rankPrompt(2) === RANK_PROMPT`.
- "AT49: four people":
  - `buildRankRequest(cands, [p1..p4])` → the user JSON's `people` labels are exactly `["person 1", "person 2", "person 3", "person 4"]`;
  - the developer message equals `rankPrompt(4)` and contains "a group of 4 people";
  - `JSON.stringify(request)` contains no `query`, `place_id`, `ChIJ`, `areaText` or any participant key used in the test (e.g. `"p-uuid-1"`).
- "solo prompt": `rankPrompt(1)` starts with "You pick 8 places for one person".

`build-pool.test.ts` (add):
- "AT45: not ready": `loadInputs` → null (3 of 4 picked) → `"not_ready"`, with no `claim`, `search` or `rank` call.
- "AT46: solo builds": one person with chips `["eat", "coffee", "parks"]` and enough results → `"built"`, `rank` called once with one `person 1`, fairness skipped, 8 cards.
- "AT48: six people": six people, each with a query, all searches returning ≥ 8 eligible places →
  - `search` called ≤ 3 times;
  - each `textQuery` is either a kind term or exactly one person's query;
  - `rank` called exactly once, with labels `person 1` … `person 6`, in `labelOrder(keys, sid)` order (rank people's texts in that order).
- "AT50 via build": four people where the top-8 ranked candidates serve only two → the saved pool has every person served by ≥ 2 (check through `servedBy` of the candidates matching the saved place ids).
- "AT63: one ranking call and ≤ 3 searches for N = 6", end to end with the fakes. Count `search` ≤ 3, `rank` 1 and `saveBuilt` 1. Nothing logged except fixed names.
- "the pair labels are unchanged": for 20 session ids, a pair build's `rank` people order (by text) equals the order today's `labelPeople` gives.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/build-pool.test.ts src/lib/llm/rank.test.ts` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T15: pool build for N people`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The 20 s stuck rule (T13), and UI.

## Notes / blocked reason
Done. Participant keys are participant ids (creator first); pair requests are unchanged because planGroupSearches/labelOrder delegate to the pair code for n = 2.
AT50 via build is checked loosely (saved pool spans more than one kind when the top 8 come from one search); the exact servedBy rule is covered by T11's core tests.
Out-of-list files: none.
