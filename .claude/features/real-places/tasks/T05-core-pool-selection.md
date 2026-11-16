# T05: Core: pool selection, snapshot and place-card data

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04
Parallel group: D (with T09, T11, T14; disjoint files)
Covers: AT25, AT26 (rotation), AT28, AT30, AT32 (formatting), AT36 (Maps URL), AT37 (snapshot fields); R19 (ref validation), R20, R21, R22, R25, R28, R29

## Goal
Pure functions that validate the ranking call's references, fill from a rotation across searches, enforce fairness (each person served by up to 3 cards), shuffle the 8 into a per-session order, and sanitise them into the stored snapshot shape. Plus the pure display data of a pool card (rating and price text, Maps URL, photo URLs) that the data layer (T10) and the UI (T17, T18) use.

## Context to read first
- `CLAUDE.md`
- `.claude/features/real-places/spec.md`: R19–R22, R29, AT25, AT26, AT28, AT30, AT37
- `.claude/features/real-places/plan.md` → *Server logic → Pure core* (`pool.ts`), *Decisions* P7–P9
- `src/lib/core/place-search.ts` (T04: `Candidate`), `src/lib/core/places.ts` (T03), `src/lib/core/random.ts` (`seededRandom`, `shuffle`)

## Design (copied from plan.md)
**`src/lib/core/pool.ts`**
```ts
export const POOL_SIZE = 8;
export const FAIR_MIN = 3;
export function validRankRefs(refs: readonly number[], candidates: readonly Candidate[]): number[];
// keep refs that belong to a candidate, first occurrence only, in the model's order, at most 8
export function rotationOrder(candidates: readonly Candidate[]): Candidate[];
// group by searchIndex ascending; each group sorted by rankInSearch; then pass after pass take the next card of each group in turn
export function preferenceOrder(candidates: readonly Candidate[], validRefs: readonly number[]): Candidate[];
// the candidates for validRefs in that order, then rotationOrder of all the others
export function enforceFairness(order: readonly Candidate[]): Candidate[];
export function labelPeople(sessionId: string): ["creator", "guest"] | ["guest", "creator"];
// seededRandom(sessionId + ":labels")() < 0.5 → ["creator","guest"] (creator is person 1), else ["guest","creator"]
export function shufflePool(cards: readonly Candidate[], sessionId: string): Candidate[];
// shuffle(cards, seededRandom(sessionId + ":pool"))
export function selectPool(candidates: readonly Candidate[], validRefs: readonly number[], sessionId: string): Candidate[];
// throws if candidates.length < 8; = shufflePool(enforceFairness(preferenceOrder(candidates, validRefs)), sessionId)
export type PoolCardSnapshot = { position: number; placeId: string; kind: PlaceKind; name: string; shortArea: string | null;
  rating: number | null; ratingCount: number | null; priceLevel: 1 | 2 | 3 | 4 | null; priceCurrency: string | null;
  photoName: string | null; photoAuthorName: string | null; photoAuthorUri: string | null };
export function toSnapshot(cards: readonly Candidate[]): PoolCardSnapshot[];
```
**`enforceFairness`** (R21, pinned):
- `pool = order.slice(0, 8)`; `idx(c)` = its index in `order`; `serves(c, r) = c.servedBy.includes(r)`; `served(pool, r)` = count of pool cards serving `r`; `target(r) = min(3, count of order serving r)`.
- For `P` of `["creator", "guest"]` (Q = the other role), while `served(pool, P) < target(P)`:
  - `add` = the first card of `order` that is not in `pool` and serves `P`;
  - `remove` = among pool cards that don't serve `P` **and** for which `served(pool, Q) - (serves(c, Q) ? 1 : 0) >= target(Q)`, the one with the largest `idx`;
  - replace `remove` with `add`.
- Return `pool` sorted by `idx`.

**`toSnapshot`** (R29, sanitising so DB checks can't fail):
- `position` = array index + 1.
- `placeId` = `place.id`. If it's not 1–300 chars, throw `new Error("invalid place id")` (no data in the message).
- `kind`.
- `name` = `place.name.trim().slice(0, 200)`.
- `shortArea` = trimmed, first 100 chars; `""` or null → null.
- `rating` = finite and 1 ≤ r ≤ 5 → `Math.round(r * 10) / 10`, else null.
- `ratingCount` = an integer ≥ 0, else null.
- `priceLevel` as given.
- `priceCurrency` = matches `/^[A-Z]{3}$/`, else null.
- `photoName` = `photo?.name` if ≤ 500 chars and matches `/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/`, else null.
- `photoAuthorName` = trimmed, first 200 chars, `""` → null.
- `photoAuthorUri` = starts with `https://` and ≤ 500 chars, else null.
- When `photoName` is null, both author fields are null.
- **No other field.**

**`src/lib/core/place-card.ts`** (display data; no React):
```ts
export function formatRating(rating: number | null, count: number | null): string | null;
// null rating → null; count null → "4.5 ★"; else "4.5 ★ (1,203)" (rating.toFixed(1); count.toLocaleString("en-US"))
export function currencySymbol(code: string | null): string; // INR "₹", GBP "£", EUR "€", JPY "¥", USD "$", anything else or null "$"
export function formatPrice(level: 1 | 2 | 3 | 4 | null, currency: string | null): { text: string; label: string } | null;
// null → null; else { text: currencySymbol(currency).repeat(level), label: `Price level ${level} of 4` }
export function mapsUrl(placeId: string, name: string): string;
// "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(name) + "&query_place_id=" + encodeURIComponent(placeId)
export function photoSrc(code: string, cardId: string, size: "card" | "row"): string; // `/s/${code}/photo/${cardId}?size=${size}`
export type PlaceInfo = { kind: PlaceKind; shortArea: string | null; rating: string | null;
  price: { text: string; label: string } | null; mapsUrl: string;
  photo: { cardSrc: string; rowSrc: string; authorName: string | null; authorUri: string | null } | null };
export type DeckCard = { id: string; title: string; category: string; emoji: string; blurb: string; place?: PlaceInfo };
export type PoolCardRow = { id: string; placeId: string; kind: PlaceKind; name: string; shortArea: string | null; rating: number | null;
  ratingCount: number | null; priceLevel: 1 | 2 | 3 | 4 | null; priceCurrency: string | null; hasPhoto: boolean;
  photoAuthorName: string | null; photoAuthorUri: string | null };
export function poolRowToDeckCard(row: PoolCardRow, code: string): DeckCard;
// { id, title: name, category: kindArt(kind), emoji: kindEmoji(kind), blurb: shortArea ?? "",
//   place: { kind, shortArea, rating: formatRating(rating, ratingCount), price: formatPrice(priceLevel, priceCurrency),
//            mapsUrl: mapsUrl(placeId, name),
//            photo: hasPhoto ? { cardSrc: photoSrc(code, id, "card"), rowSrc: photoSrc(code, id, "row"), authorName: photoAuthorName, authorUri: photoAuthorUri } : null } }
```
A `DeckCard` is a superset of `DeckActivity` (`src/lib/db/swipes.ts`), so pool cards render with `ActivityCard` until T17 adds `PlaceCard`. Price symbols are per card (user decision 2026-11-16, spec *Amendments*): each card's stored `priceCurrency` picks the symbol, and a missing or unknown code shows `$`.

## Files
- Create: `src/lib/core/pool.ts`, `src/lib/core/pool.test.ts`
- Create: `src/lib/core/place-card.ts`, `src/lib/core/place-card.test.ts`

## Steps
1. Write the tests; see them fail.
2. Implement.
3. `npx vitest run src/lib/core/pool.test.ts src/lib/core/place-card.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/core/pool.test.ts`. The helper `cand(ref, searchIndex, rankInSearch, servedBy, over?)` builds a `Candidate` with a valid `place` (id `"p<ref>"`, name `"Place <ref>"`, rating 4.2, photo `{ name: "places/p<ref>/photos/ph<ref>", authorName: "A", authorUri: "https://maps.google.com/maps/contrib/1" }`).
- "AT25: unknown and duplicate refs": with 20 candidates (refs 1–20), `validRankRefs([3, 99, 5, 3, 7, 0, 1, 2, 4, 6], c)` → `[3, 5, 7, 1, 2, 4, 6]` (7 valid). Then `preferenceOrder` starts with those 7, and the 8th card is the first `rotationOrder` card not among them.
- "validRankRefs keeps at most 8": 12 valid refs → the first 8.
- "AT26: rotation": three searches with 4 results each (refs 1–4 search 0, 5–8 search 1, 9–12 search 2) → `rotationOrder` refs `[1,5,9,2,6,10,3,7,11,4,8,12]`; uneven groups (search 1 has only 1 result) → `[1,5,9,2,10,3,11,…]`.
- "AT26: no ranking": `preferenceOrder(c, [])` equals `rotationOrder(c)`.
- "AT28: guest gets at least 3":
  - 10 creator-only candidates (search 0) and 4 guest-only (search 1);
  - valid refs = 8 creator-only refs.

  → `enforceFairness(preferenceOrder(...))` has 8 cards, exactly 3 serve the guest (the 3 best-placed guest cards in preference order), 5 serve the creator, and the removed creator cards are the last ones in preference order.
- "AT28: guest has only 2": 2 guest-only candidates → both are in the pool and 6 creator cards remain.
- "AT28: a query-search card counts": a candidate with `servedBy: ["guest"]` from a query search counts toward the guest (no special case: assert via the count).
- "fairness never drops the other below target": creator has exactly 3 creator-only cards in the pool, the guest needs 2 more, and the pool's other cards are shared (`servedBy` both) → no creator-only card is removed while the creator would fall below 3.
- "a shared card counts for both": 8 cards all `["creator","guest"]` → unchanged.
- "AT30: deterministic": `selectPool(c, refs, "s1")` twice → deep-equal.
- "AT30: varies across sessions": 20 session ids, identical candidates and refs → at least 2 different orders, and the three creator-only cards aren't always in positions 1–3 (across the 20, some session has a creator-only card at position ≥ 4).
- "selectPool throws with 7 candidates".
- "labelPeople": deterministic per id; across 20 ids both orders occur.
- "AT37: toSnapshot fields": keys of each entry are exactly the 12 `PoolCardSnapshot` keys; positions 1..8.
- "toSnapshot sanitises":
  - name `"  X  "` → `"X"`; a 250-char name → 200 chars;
  - rating 4.56 → 4.6; rating 0, 6 and NaN → null;
  - ratingCount -1 and 2.5 → null;
  - currency `"inr"`, `"IN"`, `""` and `"INRR"` → null; `"INR"` and `"GBP"` kept; `null` stays null;
  - photo name `"../../etc"` → null with both author fields null;
  - author URI `"http://x"` → null;
  - shortArea `""` → null.
- "toSnapshot throws on an empty place id".

`src/lib/core/place-card.test.ts`:
- "AT32: rating": `(4.5, 1203)` → `"4.5 ★ (1,203)"`; `(4, 12)` → `"4.0 ★ (12)"`; `(4.5, null)` → `"4.5 ★"`; `(null, 50)` → null (never "0").
- "AT32: price": `(2, "INR")` → `{ text: "₹₹", label: "Price level 2 of 4" }`; `(4, null)` → `{ text: "$$$$", label: "Price level 4 of 4" }` (missing currency falls back to `$`); `(1, "GBP")` → `"£"`; `(2, "EUR")` → `"€€"`; `(1, "JPY")` → `"¥"`; `(2, "USD")` → `"$$"`; `(3, "XYZ")` → `"$$$"`; `(null, "INR")` → null.
- "currencySymbol": `"INR"` → `"₹"`, `"GBP"` → `"£"`, `"EUR"` → `"€"`, `"JPY"` → `"¥"`, `"USD"` → `"$"`, `null` → `"$"`, `"XYZ"` → `"$"`, `"inr"` → `"$"` (codes are matched exactly).
- "AT36: Maps URL": `mapsUrl("ChIJ+/x", "Café & Co")` → starts with `https://www.google.com/maps/search/?api=1&query=`, contains `query_place_id=ChIJ%2B%2Fx`, and contains no `/s/`, `code` or `session`.
- "photoSrc": `photoSrc("AbcDef1234", "uuid", "row")` → `/s/AbcDef1234/photo/uuid?size=row`.
- "poolRowToDeckCard": two rows from one pool, one `priceLevel 2, priceCurrency "INR"` and one `priceLevel 2, priceCurrency null` → `place.price.text` `"₹₹"` and `"$$"` (per card, not per session). A full row → the exact `DeckCard` (title = name, category `food-drink` for a restaurant, emoji 🍜, blurb = shortArea, both photo srcs); `hasPhoto: false` → `place.photo === null`; `shortArea: null` → `blurb ""`. The result has no `placeId` or photo-name field at the top level (only inside `mapsUrl`).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/pool.test.ts` passes, and `npm test` passes
- [ ] One commit on the feature branch: `T05: core: pool selection, snapshot and place-card data`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Calling OpenAI (T09) or the flow that composes these (T10).
- React components (T17, T18).

## Notes / blocked reason
