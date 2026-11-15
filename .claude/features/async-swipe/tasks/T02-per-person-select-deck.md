# T02: Per-person selectDeck

Feature: async-swipe
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT4 (deck part), AT12, AT13, AT14, AT15, AT16, AT17 (deck part), AT18 (pure part), AT19

## Goal
`selectDeck(catalogue, interest, seed)` builds one person's 5-card deck from their picks alone (R5, R6). The old two-person function stays, renamed `selectSharedDeck`, only until T08 deletes it.

## Context to read first
- `CLAUDE.md`
- `.claude/features/async-swipe/spec.md` (R5, R6, AT12–AT19)
- `src/lib/core/select-deck.ts` (current two-person version: `shuffle`, `rotate`, `DeckCandidate`, `Interest`)
- `src/lib/core/random.ts` (`seededRandom`)
- `src/lib/core/select-deck.test.ts`, `src/lib/core/catalogue.fixture.ts` (fixture: 25 activities; Food & drink 5, Entertainment 6, Active 4, Outdoors 4, Culture 3, Chill 3; ids `id-<slug>`)
- `src/lib/flows/ensure-deck.ts` and its test (they import `selectDeck`; you only rename the import)

## Design (copied from plan.md)
```ts
export const DECK_SIZE = 5;
export type DeckCandidate = { id: string; category: string; position: number; active: boolean };
export type Interest = { categories: readonly string[]; matchedIds: readonly string[] };
export function selectDeck(catalogue: readonly DeckCandidate[], interest: Interest, seed: string): string[];
```
Algorithm, pinned:
1. `rng = seededRandom(seed)`.
2. `eligible` = active candidates sorted by `position` (result never depends on input order).
3. `rank`: `shuffle(eligible, rng)` (the existing Fisher–Yates helper), index = rank. Every later "best" = lowest rank.
4. `deck = []`, then three tiers, each filled with `fill(pool)` until `deck.length === DECK_SIZE` or the pool is used up:
   - tier 1 pool: eligible whose id is in `interest.matchedIds`;
   - tier 2 pool: eligible whose category is in `interest.categories`, not already in the deck;
   - tier 3 pool: every other eligible activity not already in the deck.
5. `fill(pool)`: repeat: among categories that still have a pool card not in the deck, choose the category with the **fewest cards already in the deck (counting every tier so far)**; tie → the category whose best remaining pool card has the lowest rank; add that best card.
6. Return `shuffle(deck, rng).map((a) => a.id)` (same `rng`, consumed after step 3).

The seed will be the participant id (T03), so it never depends on the other person.

Keep the old function as `export function selectSharedDeck(catalogue, creator, guest, seed)` with its body unchanged and a comment `// Legacy two-person deck: still used by flows/ensure-deck.ts until T08 deletes both.` Update `src/lib/flows/ensure-deck.ts` and `ensure-deck.test.ts` to import and call `selectSharedDeck` (rename only).

## Files
- Modify: `src/lib/core/select-deck.ts`
- Modify: `src/lib/core/select-deck.test.ts`
- Modify: `src/lib/flows/ensure-deck.ts` (import rename only)
- Modify: `src/lib/flows/ensure-deck.test.ts` (import rename only)

## Steps
1. In `select-deck.test.ts`, rename the existing describe to `"selectSharedDeck (legacy, removed in T08)"` and switch its calls to `selectSharedDeck`.
2. Add the new describe `"selectDeck (per person)"` with the tests below; run `npx vitest run src/lib/core/select-deck.test.ts` and see them fail.
3. Rename the old function, write the new one (reuse `shuffle`; write `fill` as a small local helper).
4. Rename the import in `ensure-deck.ts` and its test.

## Tests
File `src/lib/core/select-deck.test.ts`, describe `"selectDeck (per person)"`. Helpers: `me = (cats: string[], matched: string[] = []) => ({ categories: cats, matchedIds: matched })`; `SEEDS` = 20 seeds `participant-0`…`participant-19`; `cat(id)` from the fixture. Every case runs over all 20 seeds unless stated.
- **"AT12: three small chips spread 2/2/1"**: `me(["culture","chill","outdoors"])` → length 5; every card in those categories; each category count ≥ 1 and ≤ 2.
- **"AT13: matched first, then one per chip"**: `me(["food-drink","culture","chill"], ["id-bowling","id-karaoke"])` → contains `id-bowling` and `id-karaoke`; exactly one card each from food-drink, culture and chill; length 5.
- **"AT14: five matched ids are the deck"**: matched = `id-bowling, id-karaoke, id-hike, id-museum, id-spa-day`, chips `["food-drink","active","entertainment"]` → set equals those 5.
- **"AT15: all six chips give five different categories"**: 5 distinct categories.
- **"AT16: small chosen categories are topped up"**: test catalogue = the fixture with every `chill` and `outdoors` activity set `active: false`; chips `["culture","chill","outdoors"]`, so the chosen categories hold only the 3 active culture cards → the deck is those 3 culture cards plus 2 cards from other categories (not culture, chill or outdoors), length 5.
- **"AT17: fewer than 5 active returns them all"**: catalogue with only 4 active → those 4 (length 4). **"AT17: retired activities never appear"**: retire `id-museum` (culture) with chips including culture and `id-museum` in matched → never in any deck.
- **"AT4: guest chips stay within their categories"**: `me(["active","outdoors","entertainment"])` → every card is active, outdoors or entertainment. With matched `["id-spa-day"]` → every card is in those categories or is `id-spa-day`.
- **"AT18: the signature takes one person's interest only"**: `selectDeck.length === 3`; and for one seed, the deck for a fixed interest is identical across 10 calls (the other person's picks can't be passed).
- **"AT19: same seed, same deck"**: two calls with identical inputs and seed are `toEqual`.
- **"AT19: identical picks, different participants differ"**: `me(["culture","chill","outdoors"])` over 20 seeds → at least two decks differ (order or content).
- **"AT19: matched cards are not always first"**: AT13's picks over 20 seeds → not every deck has `id-bowling` and `id-karaoke` in positions 0–1.
- **"tier 1 counts toward rotation"**: chips `["active","outdoors","culture"]`, matched `["id-bowling"]` (active) → over 20 seeds, active count ≤ 2 and outdoors ≥ 1 and culture ≥ 1.
- **"independent of catalogue input order"**: reversed catalogue gives the same deck per seed.
- **"no active activities → []"**.
- **"inactive matched ids are ignored"**: matched id whose activity is inactive → not in the deck, deck still 5.

The renamed legacy tests must still pass unchanged apart from the function name.

## Done when
- [ ] `npx vitest run src/lib/core/select-deck.test.ts src/lib/flows/ensure-deck.test.ts` passes
- [ ] `npm run check` and `npm test` pass
- [ ] One commit on the feature branch: `T02: per-person selectDeck`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Using the new function anywhere (T03).
- Deleting `selectSharedDeck`, `flows/ensure-deck.ts` or their tests (T08).
- Changing `seededRandom`.

## Notes / blocked reason
Plan Q1 (a) applied: a tier 1 (typed-match) card counts toward its category in the rotation, exactly as the pinned algorithm does. No deviations.
