# T11: Core: place searches and fairness for N people

Feature: plan-setup (PR 2)
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T08 (PR 1 merged)
Covers: AT48 (plan part), AT50, AT69, and AT32/R36 for the pool (pair outputs unchanged)

## Goal
The places search plan, candidate collection, fairness and person labels work for 1 to 6 people, identified by string keys. For two people the outputs are exactly today's.

## Context to read first
- `CLAUDE.md` (real-places notes; *Places sessions*)
- `.claude/features/plan-setup/spec.md`: R29–R32 (R29 defines "shared" as chosen by at least min(2, N) people), D8, AT69
- `.claude/features/real-places/spec.md`: R17, R19, R21 (today's pair rules)
- `src/lib/core/place-search.ts` (`planSearches`, `collectCandidates`, `SearchPerson`, `PlannedSearch`, `ROLE_ORDER`), `src/lib/core/pool.ts` (`enforceFairness`, `labelPeople`, `selectPool`, `FAIR_MIN`, `POOL_SIZE`), `src/lib/core/random.ts`
- `src/lib/core/place-search.test.ts`, `src/lib/core/pool.test.ts`

## Design (copied from plan.md)
- `export type PersonKey = string`. `SearchPerson = { key: PersonKey; kinds: readonly PlaceKind[]; query: string | null }`, renamed from `role: Role`. `PlannedSearch.servedBy: PersonKey[]`. `Candidate.servedBy: PersonKey[]`.
- `planSearches(creator, guest, sessionId)` keeps its exact algorithm, reading `.key` where it read `.role`. Replace `ROLE_ORDER` with `[creator.key, guest.key]`.
- `planGroupSearches(people: readonly SearchPerson[], sessionId): PlannedSearch[]` (people in join order):
  - `people.length === 2` → `return planSearches(people[0], people[1], sessionId)`;
  - otherwise (N = 1 or 3..6):
    - `rngK = seededRandom(sid + ":kinds")`, `rngP = seededRandom(sid + ":people")`, `count(k)` = number of people whose kinds include k, `min2 = Math.min(2, N)`.
    1. `order = shuffle(people, rngP)`.
    2. `popular` = for c from N down to min2: `shuffle(PLACE_KINDS.filter(k => count(k) === c), rngK)`, concatenated in that order.
    3. `own[i]` for each person in **join order** (rng consumed in join order): `shuffle(PLACE_KINDS.filter(k => people[i].kinds.includes(k) && count(k) < min2), rngK)`.
    4. Add searches until `MAX_SEARCHES` (3):
       1. `popular[0]` (if any);
       2. for p in `order`: p's query, if non-null and its normalised form (`trim().toLowerCase()` with whitespace runs collapsed, as today) is non-empty and unused. `servedBy` is every person (join order) with the same normalised query;
       3. `popular.slice(1)`;
       4. round-robin over `order`, taking the next unused kind from that person's `own` list and skipping exhausted lists, until all lists are empty.
    5. A kind search's `servedBy` is every person (join order) whose kinds include it. Kinds are never repeated.
- `collectCandidates(searches, results, bounds, order: readonly PersonKey[] = ["creator", "guest"])`: today's logic, with `ROLE_ORDER` replaced by `order` (servedBy merged and sorted in that order).
- `pool.ts`:
  - `export function fairTarget(n: number): number { return Math.min(FAIR_MIN, Math.floor(POOL_SIZE / n)); }` → 3, 2, 2, 1, 1 for N = 2, 3, 4, 5, 6 (spec R31).
  - `enforceFairness(order, people: readonly PersonKey[] = ["creator", "guest"], k = FAIR_MIN)`:
    - `target(p) = min(k, #order serving p)`;
    - for each p in `people` order, while `served(pool, p) < target(p)`: `add` = first card in `order` not in the pool that serves p; `removable` = pool cards c with `!serves(c, p)` **and**, for every q ≠ p with `serves(c, q)`, `served(pool, q) − 1 ≥ target(q)`;
    - if there's no add or nothing removable, break; else replace the removable card with the **largest** `order` index by `add`;
    - return the pool sorted by `order` index.
    - For two people this is identical to today's rule, so the existing tests must stay green unchanged apart from fixture key names.
    - It always reaches every target when Σ targets ≤ 8, which `fairTarget` guarantees (proof sketch in plan.md).
  - `labelOrder(keys: readonly PersonKey[], sessionId): PersonKey[]`: for 2 keys, `labelPeople(sessionId)[0] === "creator" ? [keys[0], keys[1]] : [keys[1], keys[0]]`; otherwise `shuffle(keys, seededRandom(sessionId + ":labels"))`. `labelPeople` stays.
  - `selectPool(candidates, validRefs, sessionId, people: readonly PersonKey[] = ["creator", "guest"])`: with one person, skip `enforceFairness` (no fairness rule for solo); else `enforceFairness(preferenceOrder(...), people, fairTarget(people.length))`. Then `shufflePool` as today.

## Files
- Modify: `src/lib/core/place-search.ts`, `src/lib/core/place-search.test.ts`
- Modify: `src/lib/core/pool.ts`, `src/lib/core/pool.test.ts`
- Modify: `src/lib/flows/build-pool.ts`: **only** the mechanical rename (`role:` → `key:` in the two `planSearches` arguments) so it compiles. T15 rewrites it.

## Steps
1. In the existing tests, rename only the fixture field `role:` → `key:`. Expected values stay (`"creator"` / `"guest"` strings). Watch them still pass after the rename; this proves the pair path is unchanged.
2. Write the new tests below and watch them fail.
3. Implement. Run `npx vitest run src/lib/core/place-search.test.ts src/lib/core/pool.test.ts`, `npm test` and `npm run check`.

## Tests
`place-search.test.ts` (add):
- "pairs delegate": for 50 seeded random pairs of kinds and queries, `planGroupSearches([c, g], sid)` deep-equals `planSearches(c, g, sid)`.
- "AT48: six people with six queries make at most 3 searches":
  - six people, each with a distinct query and kinds; one kind is chosen by 4 of them;
  - expected: `length ≤ 3`, the first is that kind (the most-shared), and the next two are queries of the first two people in `shuffle(people, seededRandom(sid + ":people"))`;
  - each query search is a single person's query text exactly, and `servedBy` has exactly that person.
- "identical queries are searched once": three people, two with "Rooftop bar" and "rooftop  bar" → one query search, `servedBy` both (join order).
- "most-shared kind first, ties fixed per session": three people where `bar` and `cafe` are each chosen by 3. The first search is the same kind on every call with the same session id, and a different session id can pick the other (find such an id in the test).
- "AT69: no shared kind": three people with disjoint kinds (`[bar]`, `[cafe]`, `[park]`), and the second with a query → the first search is that query (`type "query"`), not a kind.
- "AT69: solo" / "solo": one person with kinds `[cafe, park]` and a query → `[cafe or park (step 1), query, the other kind]`. No `servedBy` other than that person.
- "deterministic": the same inputs and session id give the same plan; reordering nothing changes nothing.

`pool.test.ts` (add):
- "fairTarget": `[2,3,4,5,6].map(fairTarget)` equals `[3, 2, 2, 1, 1]` (min(3, 4) = 3; ⌊8/3⌋ = 2; ⌊8/4⌋ = 2; ⌊8/5⌋ = 1; ⌊8/6⌋ = 1), matching spec R31.
- "AT50: N = 4 each served by ≥ 2": 4 keys. 20 candidates whose first 8 by preference serve only p1 and p2, with ≥ 2 later candidates serving each of p3 and p4. `enforceFairness(order, keys, 2)` gives a pool where each key is served by ≥ 2 cards, with size 8.
- "AT50: N = 5 each served by ≥ 1": the same pattern with 5 keys and k = 1.
- "AT50: N = 2 unchanged": the existing pair fairness tests pass, with `people` defaulted.
- "fairness can't be met when candidates are missing": p4 has only 1 serving candidate and k = 2 → p4 is served by 1, and nobody else falls below their target.
- "labelOrder": for 2 keys it agrees with `labelPeople` for 20 session ids. For 4 keys it's a permutation, stable per session id.
- "selectPool solo skips fairness": one key, 10 candidates → 8 cards, equal to `shufflePool(preferenceOrder(...).slice(0, 8), sid)`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/place-search.test.ts src/lib/core/pool.test.ts` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T11: place searches and fairness for N`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `buildPool`, `rank.ts` and the DB inputs (T15).

## Notes / blocked reason
