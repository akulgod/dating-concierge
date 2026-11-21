# T05: Core: pool selection and place view

Feature: real-places
Status: done
Model: sonnet
Depends on: T04
Parallel group: D (with T07b, T09, T11; disjoint files)
Covers: AT25, AT26 (rotation), AT28, AT30, AT32 (formatting), AT36 (Maps URL), AT37 (stored fields), AT41 (no Google URLs in views), AT54 (which ids to fetch), AT55 (couldn't-load mapping); R19 (ref validation), R20–R22, R25, R28, R29, R45–R47

## Goal
Two pure modules.
- `pool.ts`: validate the ranking call's references, fill from a rotation across searches, enforce fairness, shuffle the 8 per session, and reduce them to what's stored (place ID, kind, position).
- `place-view.ts`: everything a place card or result row shows, computed from **one fresh Place Details response** (or its failure): name, area, rating and price text, the Maps link, photo and credit (as our own photo URLs), the couldn't-load view, and which card ids the swipe screen still needs to fetch.

## Context to read first
- `CLAUDE.md`
- `.claude/features/real-places/spec.md`: R19–R22, R25, R28, R29, R45–R47, A4, A5, A12, *Proposed copy* (Card, Result row, Couldn't load), AT25–AT30, AT32, AT36, AT37, AT54, AT55
- `.claude/features/real-places/plan.md` → *Server logic → Pure core* (`pool.ts`, `place-view.ts`), *Decisions* P7–P10, P16, P19
- `src/lib/core/place-search.ts` (T04: `Candidate`), `src/lib/core/places.ts` (T03: kinds, patterns, `PlaceDetails`, `PhotoSize`), `src/lib/core/random.ts` (`seededRandom`, `shuffle`), `src/lib/core/categories.ts`

## Design (copied from plan.md)
**`src/lib/core/pool.ts`**
```ts
export const POOL_SIZE = 8;
export const FAIR_MIN = 3;
export function validRankRefs(refs: readonly number[], candidates: readonly Candidate[]): number[];
// refs that belong to a candidate, first occurrence only, in the model's order, at most 8
export function rotationOrder(candidates: readonly Candidate[]): Candidate[];
// group by searchIndex ascending; each group by rankInSearch; then pass after pass take the next of each group in turn
export function preferenceOrder(candidates: readonly Candidate[], validRefs: readonly number[]): Candidate[];
// the candidates for validRefs in that order, then rotationOrder of all the others
export function enforceFairness(order: readonly Candidate[]): Candidate[];
export function labelPeople(sessionId: string): ["creator", "guest"] | ["guest", "creator"];
// seededRandom(sessionId + ":labels")() < 0.5 → ["creator","guest"] (creator is person 1), else ["guest","creator"]
export function shufflePool(cards: readonly Candidate[], sessionId: string): Candidate[]; // shuffle(cards, seededRandom(sessionId + ":pool"))
export function selectPool(candidates: readonly Candidate[], validRefs: readonly number[], sessionId: string): Candidate[];
// throws if candidates.length < 8; = shufflePool(enforceFairness(preferenceOrder(candidates, validRefs)), sessionId)
export type PoolCardInsert = { position: number; placeId: string; kind: PlaceKind };
export function toPoolCards(cards: readonly Candidate[]): PoolCardInsert[];
// position = index + 1; placeId = place.id, must match PLACE_ID_RE else throw new Error("invalid place id"); kind. Nothing else (R29).
```
**`enforceFairness`** (R21, pinned):
- `pool = order.slice(0, 8)`; `idx(c)` = its index in `order`; `serves(c, r) = c.servedBy.includes(r)`; `served(pool, r)` = count serving `r`; `target(r) = min(3, count of order serving r)`.
- For `P` of `["creator", "guest"]` (Q = the other), while `served(pool, P) < target(P)`:
  - `add` = the first card of `order` not in `pool` that serves `P`;
  - `remove` = among pool cards that don't serve `P` **and** for which `served(pool, Q) - (serves(c, Q) ? 1 : 0) >= target(Q)`, the one with the largest `idx`;
  - replace `remove` with `add`.
- Return `pool` sorted by `idx`.

**`src/lib/core/place-view.ts`**
```ts
export type PoolCardRef = { id: string; placeId: string; kind: PlaceKind };
export type PlaceCardBase = { id: string; kind: PlaceKind; label: string; emoji: string; art: Category; mapsUrl: string };
export type PlaceCredit = { name: string; profileUrl: string; avatarSrc: string | null };
export type PlaceViewOk = PlaceCardBase & { status: "ok"; name: string; shortArea: string | null; rating: string | null;
  price: { text: string; label: string } | null; photo: { src: string; credit: PlaceCredit; viewUrl: string } | null };
export type PlaceViewUnavailable = PlaceCardBase & { status: "unavailable" };
export type PlaceView = PlaceViewOk | PlaceViewUnavailable;
export const PlaceViewSchema: z.ZodType<PlaceView>;
// z.discriminatedUnion("status", [...]) of strictObjects with exactly these keys; `src`/`avatarSrc` must start with "/s/";
// `mapsUrl`, `profileUrl`, `viewUrl` must start with "https://". The client parses the card route's JSON with it (T17).
export type PhotoUrlFn = (size: PhotoSize, ref: string) => string | null;

export function formatRating(rating: number | null, count: number | null): string | null;
// null rating → null; count null → "4.5 ★"; else "4.5 ★ (1,203)" (rating.toFixed(1); count.toLocaleString("en-US"))
export function currencySymbol(code: string | null): string; // "INR" ₹, "GBP" £, "EUR" €, "JPY" ¥, "USD" $, anything else or null $
export function formatPrice(level: 1 | 2 | 3 | 4 | null, currency: string | null): { text: string; label: string } | null;
// null → null; else { text: currencySymbol(currency).repeat(level), label: `Price level ${level} of 4` }
export function mapsUrl(placeId: string, kind: PlaceKind): string;
// "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(kindLabel(kind)) + "&query_place_id=" + encodeURIComponent(placeId)
export function normaliseGoogleUrl(raw: string | null): string | null;
// non-string → null; trim; leading "//" → "https://" + rest; must start "https://", ≤ 500 chars, no whitespace, `new URL` parses; else null
export function isGoogleLink(url: string): boolean;        // new URL(url).hostname matches GOOGLE_LINK_HOST_RE
export function isAvatarUrl(url: string): boolean;         // protocol https: and hostname matches AVATAR_HOST_RE
export function placeCardBase(ref: PoolCardRef): PlaceCardBase;
// { id, kind, label: kindLabel, emoji: kindEmoji, art: kindArt, mapsUrl: mapsUrl(placeId, kind) }
export function placeDeckActivity(ref: PoolCardRef): { id: string; title: string; category: string; emoji: string; blurb: string };
// { id, title: kindLabel(kind), category: kindArt(kind), emoji: kindEmoji(kind), blurb: "" }  (a DeckActivity, no Google content)
export function photoSrc(code: string, cardId: string, token: string): string; // `/s/${code}/photo/${cardId}?t=${token}`
export function toPlaceView(ref: PoolCardRef, details: PlaceDetails | null,
  opts: { photo: "card" | "row" | "none"; photoUrl: PhotoUrlFn }): PlaceView;
export function wantedPlaceIds(ids: readonly string[], index: number, have: ReadonlySet<string>): string[];
// [ids[index], ids[index + 1]] without undefined entries and without ids in `have` (loaded or in flight). R45, A5.
```
**`toPlaceView`** (pinned):
1. `base = placeCardBase(ref)`. If `details === null` or `details.name?.trim()` is empty → `{ ...base, status: "unavailable" }` (R46).
2. `name` = trimmed, first 200 chars. `shortArea` = trimmed, first 100 chars, `""`/null → null.
3. `rating` = `formatRating(r, c)` where `r` is kept only if finite and 1 ≤ r ≤ 5 (else null) and `c` only if an integer ≥ 0 (else null).
4. `price` = `formatPrice(level, currency)` where `currency` is kept only if it matches `/^[A-Z]{3}$/` (else null, so `$`).
5. `photo` = null unless **all** hold: `opts.photo !== "none"`; `details.photo` set; its `name` ≤ 1000 chars (T01b), matches `PHOTO_NAME_RE` and starts with `` `places/${ref.placeId}/photos/` ``; `authorName?.trim()` non-empty; `profileUrl = normaliseGoogleUrl(authorUri)` non-null and `isGoogleLink`; `viewUrl = normaliseGoogleUrl(googleMapsUri)` non-null and `isGoogleLink`; `src = opts.photoUrl(opts.photo, name)` non-null. Then `photo = { src, viewUrl, credit: { name: authorName.trim().slice(0, 200), profileUrl, avatarSrc } }`.
6. `avatarSrc` = null unless `opts.photo === "card"`, `a = normaliseGoogleUrl(authorPhotoUri)` is non-null and `isAvatarUrl(a)`; then `opts.photoUrl("avatar", a)` (null → null).
7. Return `{ ...base, status: "ok", name, shortArea, rating, price, photo }`. **No other field**: no place ID outside `mapsUrl`, no photo name, no Google-hosted image URL.

Price symbols come from each fresh fetch (spec D24, *Amendments* 1): a missing or unknown code shows `$`.

## Files
- Create: `src/lib/core/pool.ts`, `src/lib/core/pool.test.ts`
- Create: `src/lib/core/place-view.ts`, `src/lib/core/place-view.test.ts`

## Steps
1. Write the tests; see them fail.
2. Implement.
3. `npx vitest run src/lib/core/pool.test.ts src/lib/core/place-view.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/core/pool.test.ts`. Helper `cand(ref, searchIndex, rankInSearch, servedBy, over?)` builds a `Candidate` with place id `"p<ref>"`, name `"Place <ref>"`, rating 4.2.
- "AT25: unknown and duplicate refs": 20 candidates, `validRankRefs([3, 99, 5, 3, 7, 0, 1, 2, 4, 6], c)` → `[3, 5, 7, 1, 2, 4, 6]`; `preferenceOrder` starts with those 7, and the 8th is the first `rotationOrder` card not among them.
- "validRankRefs keeps at most 8": 12 valid refs → the first 8.
- "AT26: rotation": searches with 4 results each (refs 1–4 search 0, 5–8 search 1, 9–12 search 2) → `[1,5,9,2,6,10,3,7,11,4,8,12]`; uneven groups (search 1 has 1 result) → `[1,5,9,2,10,3,11,…]`.
- "AT26: no ranking": `preferenceOrder(c, [])` equals `rotationOrder(c)`.
- "AT28: guest gets at least 3": 10 creator-only (search 0), 4 guest-only (search 1), valid refs = 8 creator-only → 8 cards, exactly 3 guest (the 3 best-placed), 5 creator, and the removed creator cards are the last in preference order.
- "AT28: guest has only 2" → both in the pool, 6 creator cards.
- "AT28: a query-search card counts": `servedBy: ["guest"]` from a query search counts for the guest.
- "fairness never drops the other below target": creator has exactly 3 creator-only cards, guest needs 2 more, the others are shared → no creator-only card removed.
- "a shared card counts for both": 8 cards all `["creator","guest"]` → unchanged.
- "AT30: deterministic": `selectPool(c, refs, "s1")` twice → deep-equal.
- "AT30: varies across sessions": 20 session ids, identical inputs → ≥ 2 different orders, and some session has a creator-only card at position ≥ 4.
- "selectPool throws with 7 candidates".
- "labelPeople": deterministic; both orders across 20 ids.
- "AT37: toPoolCards stores only id, kind, position": each entry's keys are exactly `["kind","placeId","position"]` (sorted); positions 1..8 in order.
- "toPoolCards throws on a bad place id": `""` and `"a b"` → throws `"invalid place id"` (message contains no place data).

`src/lib/core/place-view.test.ts`. `ref = { id: "c1", placeId: "ChIJabc", kind: "restaurant" }`; `full` = a `PlaceDetails` with name `"Vaishali"`, shortArea `"Koregaon Park"`, rating 4.5, count 1203, level 2, currency `"INR"`, photo `{ name: "places/ChIJabc/photos/ph1", authorName: "Asha", authorUri: "//maps.google.com/maps/contrib/101", authorPhotoUri: "//lh3.googleusercontent.com/a-/xyz=s128-c", googleMapsUri: "https://maps.google.com/?cid=1&photo=1" }`; `photoUrl = (size, r) => "/s/Code123456/photo/c1?t=" + size + ":" + r.length` (a fake that never echoes the ref).
- "AT32: full card": `toPlaceView(ref, full, { photo: "card", photoUrl })` → `status "ok"`, name, shortArea, `rating "4.5 ★ (1,203)"`, `price { text: "₹₹", label: "Price level 2 of 4" }`, `photo.src` starting `/s/`, `credit.name "Asha"`, `credit.profileUrl "https://maps.google.com/maps/contrib/101"` (protocol-relative fixed), `credit.avatarSrc` starting `/s/`, `viewUrl` as given.
- "AT32: currency": GBP → `"££"`; null → `"$$"`; `"inr"` → `"$$"`; `"XYZ"` → `"$$"`.
- "AT32: no rating / no price": rating null → `rating: null` (never "0"); level null → `price: null`; rating 0, 6, NaN → null; count -1 or 2.5 with rating 4 → `"4.0 ★"`.
- "AT32: photo fallbacks → emoji tile": each of: no photo; author name `"  "`; `authorUri` null; `authorUri "http://x"`; `authorUri` on `evil.com`; `googleMapsUri` null; photo name `"places/OTHER/photos/ph1"` (another place); photo name `"../../x"`; a pattern-valid photo name of 1001 chars starting `places/ChIJabc/photos/` (T01b limit 1000; a 1000-char one is shown); `photoUrl` returning null → `photo: null`, view still `ok`.
- "A12: row photo has no avatar": `photo: "row"` → `photo.credit.avatarSrc === null`, `photoUrl` was called with `"row"` and never `"avatar"`.
- "A4: near-miss row has no photo": `photo: "none"` → `photo: null` and `photoUrl` never called.
- "avatar only from an allowed host": `authorPhotoUri "https://evil.com/a.png"` → `avatarSrc: null`, photo kept.
- "AT55: couldn't load": `toPlaceView(ref, null, …)` and a details object with `name: "  "` → exactly `{ id, kind, label: "Restaurant", emoji: "🍜", art: "food-drink", mapsUrl, status: "unavailable" }`.
- "AT36: Maps URL": `mapsUrl("ChIJ+/x", "cafe")` starts `https://www.google.com/maps/search/?api=1&query=Caf%C3%A9`, contains `query_place_id=ChIJ%2B%2Fx`, and contains no `/s/`, `code` or `session`. The ok and unavailable views of one ref have the same `mapsUrl`.
- "AT41/R26: no Google refs in a view": `JSON.stringify(toPlaceView(ref, full, { photo: "card", photoUrl }))` contains none of `googleusercontent`, `googleapis`, `places/ChIJabc/photos`, `ChIJabc` outside `query_place_id=ChIJabc`.
- "PlaceViewSchema": parses both a full ok view and an unavailable view; rejects an extra key, a `src` of `"https://lh3.googleusercontent.com/x"`, and `status: "other"`.
- "normaliseGoogleUrl": `"//maps.google.com/x"` → `"https://maps.google.com/x"`; `"https://x.com/a b"`, `"javascript:alert(1)"`, `"http://maps.google.com"`, 501 chars, `null`, `42` → null.
- "placeDeckActivity": `{ id: "c1", title: "Restaurant", category: "food-drink", emoji: "🍜", blurb: "" }`.
- "photoSrc": `photoSrc("AbcDef1234", "uuid", "tok")` → `/s/AbcDef1234/photo/uuid?t=tok`.
- "AT54: wantedPlaceIds": `ids = [c1..c8]`; index 2 with `have = {c3, c4}` → `[]`; index 3 with `have = {c3, c4}` → `["c5"]`; index 3 with `have = {c3, c4, c5}` (in flight) → `[]`; index 7 (last) with `have = {}` → `["c8"]`; index 8 → `[]`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/pool.test.ts src/lib/core/place-view.test.ts` passes, and `npm test` passes
- [ ] One commit on the feature branch: `T05: core: pool selection and place view`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Calling OpenAI (T09), Google (T07, T07b), sealing photo tokens (T14), or the loader that composes these (T14b).
- React components (T16b, T17, T18).

## Notes / blocked reason
No deviations. `PlaceViewSchema` is cast to `z.ZodType<PlaceView>` (kind/art are plain strings in the schema, narrower in the type). `selectPool` throws "not enough candidates" for fewer than 8. `rankPlaces` refs must go through `validRankRefs` before `selectPool` (T09 note).
