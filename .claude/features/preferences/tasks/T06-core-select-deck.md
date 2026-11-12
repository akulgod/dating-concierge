# T06: Core: seeded selectDeck

Feature: preferences
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04
Parallel group: C (with T05)
Covers: AT8, AT9, AT10, AT11, AT12, AT13, AT14, AT15, AT16, AT17; AT42 (the deck stays 5 and the other person's interests are unaffected)

## Goal
A pure, deterministic `selectDeck` that builds the shared deck of up to 5 cards from both people's interests (R12), seeded per session (R13).

## Context to read first
- `CLAUDE.md`
- `.claude/features/preferences/spec.md`: R12, R13, D3, D5, A4; AT8–AT17
- `src/lib/core/catalogue.fixture.ts` (T04), `src/lib/core/token.ts` (node:crypto usage in core), `src/lib/core/deck.ts` (style)

## Design (copied from plan.md)
`src/lib/core/random.ts`:
```ts
export function seededRandom(seed: string): () => number; // returns floats in [0, 1)
```
SHA-256 of `seed` (UTF-8, `node:crypto` `createHash`), with `digest().readUInt32LE(0)` seeding a **mulberry32** generator (the standard 32-bit algorithm). Same seed, same sequence.

`src/lib/core/select-deck.ts`:
```ts
export const DECK_SIZE = 5;
export type DeckCandidate = { id: string; category: string; position: number; active: boolean };
export type Interest = { categories: readonly string[]; matchedIds: readonly string[] };
export function selectDeck(catalogue: readonly DeckCandidate[], creator: Interest, guest: Interest, seed: string): string[];
```
1. `rng = seededRandom(seed)`. The RNG is consumed in exactly this order: tie shuffle (step 3), coin (step 8), final shuffle (step 11).
2. `eligible` = active candidates sorted by `position` (input order must not matter).
3. Tie rank: Fisher–Yates shuffle of a copy of `eligible` using `rng`. An activity's rank is its index in the shuffled list.
4. `rotate(items)`: sort by rank, then group by category in order of first appearance. Output round-robin: the 1st item of each category in category order, then the 2nd of each, and so on, skipping categories that have run out.
5. `interested(p, a) = p.categories.includes(a.category) || p.matchedIds.includes(a.id)`; `typed(p, a) = p.matchedIds.includes(a.id)`.
6. **Both:** `B = eligible.filter(iC && iG)`, ordered as `rotate(B where typedC || typedG)` then `rotate(B where neither typed)`.
7. **Exactly one:** `C = eligible.filter(iC && !iG)`, ordered as `rotate(C where typedC)` then `rotate(rest of C)`. `G` likewise for the guest with `typedG`.
8. Alternation: `first = rng() < 0.5 ? "creator" : "guest"` (always consumed, even if a side is empty). Merge C and G alternately starting with `first`; when one side runs out, append the rest of the other.
9. **Neither:** `rotate(eligible.filter(!iC && !iG))`.
10. `picked = [...both, ...alternated, ...neither].slice(0, DECK_SIZE)`.
11. Fisher–Yates shuffle `picked` with `rng`; return its ids.

Pure: no mutation of the inputs, no `Math.random`, no clock. Matched ids not in the active catalogue are simply never selected.

## Files
- Create: `src/lib/core/random.ts`, `src/lib/core/select-deck.ts`, `src/lib/core/select-deck.test.ts`

## Steps
1. Write `select-deck.test.ts` (below) and watch it fail.
2. Implement `random.ts`, then `select-deck.ts`.
3. `npx vitest run src/lib/core/select-deck.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/core/select-deck.test.ts`. Use `CATALOGUE` from `./catalogue.fixture` (25 active; per-category counts: food-drink 5, entertainment 6, active 4, outdoors 4, culture 3, chill 3).
- Helpers:
  - `chips(...c)` → `{ categories: c, matchedIds: [] }`;
  - `cat(id)` → the fixture category of an id;
  - `SEEDS = Array.from({ length: 20 }, (_, i) => \`seed-${i}\`)`.

  Run every property test below **for each of the 20 seeds**.
- **AT8:** creator `{food-drink, outdoors, chill}`, guest `{food-drink, active, culture}` → the deck is exactly the 5 food-drink ids (as a set).
- **AT9:** creator `{culture, chill, outdoors}`, guest `{culture, active, entertainment}` → 5 cards: all 3 culture, exactly 1 from chill ∪ outdoors, exactly 1 from active ∪ entertainment.
- **AT10:** creator `{food-drink, entertainment, active}`, guest `{outdoors, culture, chill}`. The deck has 5 cards; the counts from creator categories versus guest categories are {3, 2} in either order. The cards on each side have pairwise distinct categories (no category twice before every one of that side's categories has appeared).
- **AT11:** creator `{ categories: [food-drink, culture, chill], matchedIds: [id-bowling, id-karaoke] }`, guest `{active, entertainment, outdoors}` → the deck contains `id-bowling` and `id-karaoke`. The other 3 cards split 2/1 between creator-only and guest-only activities, in either order.
- **AT12:** both `{culture, chill, active}` (10 activities) → 5 cards, all from those categories. Each of the 3 categories has at least 1 and at most 2 cards.
- **AT13:** a custom catalogue of 8 active activities: 2 culture, 1 chill, 5 food-drink. Both choose `{culture, chill, outdoors}` → the deck contains those 3 plus exactly 2 food-drink.
- **AT14:** a catalogue of the first 4 fixture rows active plus 3 inactive rows → the deck is exactly those 4 ids (as a set), length 4.
- **AT15:** the fixture with `museum` set `active: false`, both choosing `{culture, chill, outdoors}` → `id-museum` is never in the deck, for any seed.
- **AT15b:** a matched id of an inactive activity is ignored (creator `matchedIds: ["id-museum"]` with museum inactive → not in the deck).
- **AT16a:** the same inputs and seed twice → `toEqual`.
- **AT16b:** AT9's picks over the 20 seeds → at least 2 distinct decks (compare `JSON.stringify` of the ordered arrays).
- **AT17:** AT9's picks over the 20 seeds → not every deck has the 3 culture ids at indices 0–2.
- **Text priority within both:** both `{entertainment, food-drink, active}` (15 shared), creator `matchedIds: [id-karaoke]` → karaoke is in the deck for every seed.
- **Text priority within one side:** creator `{ categories: [food-drink, culture, chill], matchedIds: [id-hike] }`, guest `{food-drink, active, entertainment}`. Both share only food-drink (5), so `id-hike` can't fit, and the deck is the 5 food-drink cards. Now change the guest to `{active, entertainment, culture}`: the shared set is culture (3), and creator-only includes hike, typed. `id-hike` must be in the deck for every seed.
- **AT42 (deck side):** creator `{ categories: [food-drink, entertainment, active], matchedIds: [id-bowling, id-karaoke, id-arcade, id-museum, id-hike] }` (as if from a prompt injection), guest `{outdoors, culture, chill}` → deck length exactly 5, and both Interest objects deep-equal their values before the call (the other person's interests can't be changed).
- **Purity:** the input arrays are unchanged after the call; the result doesn't depend on catalogue input order (shuffle the input array → same output for the same seed).
- **Fewer than 5 active in total:** 0 active → `[]`.
- **`seededRandom`:** the same seed gives the same first 5 numbers; different seeds give different first numbers; all values are in [0, 1).

## Done when
- [ ] `npx vitest run src/lib/core/select-deck.test.ts` passes
- [ ] `npm test` and `npm run check` pass
- [ ] One commit on the feature branch: `T06: Core: seeded selectDeck`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Loading picks or writing the deck (T08); `createSession` (T13).
- Any per-category cap (spec A4: none).

## Notes / blocked reason
