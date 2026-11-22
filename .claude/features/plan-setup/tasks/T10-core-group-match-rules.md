# T10: Core: match threshold, group results and rounds

Feature: plan-setup (PR 2)
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T08 (PR 1 merged)
Covers: AT28, AT29, AT31, AT32, AT33 (core), AT34 (core), AT35 (core), AT36 (core), AT37 (core), AT38 (core), AT40, AT51 (core)

## Goal
Add pure N-person versions of the match, near-miss, round-1, round-2, union and finished-last rules, with a 70% threshold. Prove by property tests that they equal today's pair rules exactly for N = 2.

## Context to read first
- `CLAUDE.md` (principle 2, *Stack & architecture* `src/lib/core/`)
- `.claude/features/plan-setup/spec.md`: *Terms* (T(N)), R17, R19–R22, R24, R25, D3, D5, D20
- `src/lib/core/results.ts`, `src/lib/core/rounds.ts` and their tests
- `src/lib/core/random.ts` (`seededRandom`, for deterministic property tests)

## Design (copied from plan.md)
`src/lib/core/group.ts`:
```ts
export const MATCH_SHARE = 0.7;
export const MAX_GROUP = 6;
export function isValidMatchShare(x: number): boolean;      // Number.isFinite(x) && x > 0.5 && x <= 1
export function matchThreshold(n: number, share = MATCH_SHARE): number; // Math.ceil(share * n - 1e-9)
export type GroupKind = "solo" | "pair" | "group";
export function groupKind(n: number): GroupKind;            // 1 → solo, 2 → pair, 3..6 → group
```
`src/lib/core/results.ts`:
```ts
export function computeGroupResults(deck: readonly string[], likes: readonly Iterable<string>[], n: number): Results;
//   count(id) = number of entries of `likes` whose Set has id
//   matches = deck.filter(id => count(id) >= matchThreshold(n)); if non-empty → nearMisses = []
//   else top = max count over deck; top === 0 → nearMisses = []; else nearMisses = deck.filter(count === top)
export function computeResults(deck, likedA, likedB): Results;  // = computeGroupResults(deck, [likedA, likedB], 2)
```
`src/lib/core/rounds.ts` (decks and people in join order; the existing exports stay, re-implemented as wrappers):
```ts
export function round2CardsFor(index: number, decks: readonly (readonly string[])[]): string[];
//   concat decks[j] for j !== index in order, drop ids in decks[index], keep first occurrences
export function hasRound1MatchIn(decks: readonly (readonly string[])[], likes: readonly Iterable<string>[], n: number): boolean;
//   some id with #{p : id ∈ decks[p] && id ∈ likes[p]} >= matchThreshold(n)  (own-deck likes only: isolates round 1)
export function unionAll(decks: readonly (readonly string[])[]): string[];   // concat, dedupe, first occurrence
export function isLastFinisherAmong(callerIndex: number, people: readonly FinishTimes[], round1Match: boolean, round2Empty: readonly boolean[]): boolean;
//   round2Start = max finishedAt over everyone; final(p) as today's isLastFinisher;
//   caller last iff for every j !== callerIndex: (final(caller), caller.finishedAt) >= (final(j), j.finishedAt) lexicographically
//   (n = 1 → true)
// wrappers:
round2Cards(own, other) = round2CardsFor(0, [own, other])
hasRound1Match(cDeck, gDeck, cLiked, gLiked) = hasRound1MatchIn([cDeck, gDeck], [cLiked, gLiked], 2)
unionDecks(a, b) = unionAll([a, b])
isLastFinisher(caller, other, m, ce, oe) = isLastFinisherAmong(0, [caller, other], m, [ce, oe])
```

## Files
- Create: `src/lib/core/group.ts`, `src/lib/core/group.test.ts`
- Modify: `src/lib/core/results.ts`, `src/lib/core/results.test.ts`
- Modify: `src/lib/core/rounds.ts`, `src/lib/core/rounds.test.ts`

## Steps
1. Copy today's `computeResults`, `round2Cards`, `hasRound1Match`, `unionDecks` and `isLastFinisher` bodies **verbatim** into the test files as `legacy*` reference functions, before changing the source.
2. Write the tests below; watch them fail.
3. Implement. All existing tests in `results.test.ts` and `rounds.test.ts` stay unchanged and green.
4. Run `npx vitest run src/lib/core/group.test.ts src/lib/core/results.test.ts src/lib/core/rounds.test.ts` and `npm run check`.

## Tests
`group.test.ts`:
- "AT28: thresholds": `matchThreshold(1..6)` equals `[1, 2, 3, 3, 4, 5]`.
- "AT29: the constant is in range": `isValidMatchShare(MATCH_SHARE) === true`. `isValidMatchShare` is false for 0.5, 0, 1.1, NaN and Infinity, and true for 0.51, 0.75 and 1.
- "AT29: 0.75 thresholds": `[2,3,4,5,6].map(n => matchThreshold(n, 0.75))` equals `[2, 3, 3, 4, 5]`, and `matchThreshold(2, x) === 2` for x in `[0.51, 0.7, 0.75, 1]`.
- "groupKind": 1 → solo, 2 → pair, 3 and 6 → group.

`results.test.ts` (add):
- "AT28: match iff like count ≥ T(N)": for each N in 2..6 and each like count c in 0..N, build `deck = ["x"]` and `likes` with c people liking x. `matches` is `["x"]` iff c ≥ T(N): N 2 → 2; 3 → 3; 4 → 3, 4; 5 → 4, 5; 6 → 5, 6.
- "AT31: near-misses are the top count below T": N = 4, deck `[W, X, Y, Z]`, likes `[[Y, Z, W], [Y, Z], [], []]`. Expected: matches `[]`, nearMisses `[Y, Z]` (W has 1).
- "AT33: nobody liked anything": N = 3, all empty → `{ matches: [], nearMisses: [] }`.
- "AT34: 5 and 4 likes both match, in deck order": N = 5, deck `[Y, X, Q]`, X liked by 5 and Y by 4 → matches `[Y, X]`.
- "AT35: solo = own likes in deck order": N = 1, deck `[a, b, c, d, e, f, g, h]`, likes `[[f, b, d]]` → matches `[b, d, f]`, nearMisses `[]`. With no likes → both empty.
- "AT51: places N = 5, 4 likes is a match": deck of 8, X liked by 4 of 5, nothing by 5 → `matches` contains X.
- "AT32: pairs equal legacy (property)": 500 cases from `seededRandom("at32")`. Random deck of 1–12 ids from a pool of 15, and random like subsets (including ids not in the deck). `computeGroupResults(deck, [a, b], 2)` deep-equals `legacyComputeResults(deck, a, b)`.

`rounds.test.ts` (add):
- "AT38: round 2 for three": A = `[1..5]`, B = `[4,5,6,7,8]`, C = `[8,9,10,11,12]` (as strings). `round2CardsFor(0, [A,B,C])` equals `[6,7,8,9,10,11,12]`. `round2CardsFor(1, …)` equals `[1,2,3,9,10,11,12]`. `round2CardsFor(2, …)` equals `[1,2,3,4,5,6,7]`. `unionAll([A,B,C])` equals `[1..12]`.
- "AT39 core: an empty round 2": with decks `[X, X, X]` (identical), every `round2CardsFor(i, …)` is `[]`.
- "AT37: a card in 3 of 4 decks liked by all 3 matches in round 1": N = 4. Card x is in decks 0, 1 and 2, and liked by those 3 → `hasRound1MatchIn` is true. Liked by only 2 → false.
- "round 1 ignores round-2 likes": N = 3. x is in decks 0 and 1, liked by 0 and 1, and also by person 2 (a round-2 like, x not in deck 2) → false (2 < 3).
- "AT36: last finisher among three": three people with `finishedAt` t1 < t2 < t3, round1Match true → only index 2 is last. With no match and round-2 finishes r = `[t5, t9, t7]` → only index 1 is last. With an empty round 2 for index 1 (r null) and others finishing after round2Start → that index isn't last.
- "AT40: pairs equal legacy (property)": 500 seeded cases. `round2CardsFor`, `hasRound1MatchIn(n = 2)`, `unionAll` and `isLastFinisherAmong` each equal the legacy pair function on random decks, likes and timestamps (including ties).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/group.test.ts src/lib/core/results.test.ts src/lib/core/rounds.test.ts` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T10: core group match rules`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Using these in `deriveSessionState` (T12). Changing `MATCH_SHARE`, which needs the user's OK.

## Notes / blocked reason
