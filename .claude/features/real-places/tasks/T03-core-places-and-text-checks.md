# T03: Core: places chips, kinds, shared types, text checks

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01 (must be `done`; apply its *Plan corrections* to the kind/type table)
Parallel group: B (with T02, T06; disjoint files)
Covers: AT2 (validation), AT9 (input shape), AT12 (keep rule), AT16, AT45 (classic chips), AT52 (query rule); R2, R8, R10 (a), R12, R43

## Goal
Pure modules for the places vocabulary (kinds, chips, fallback mapping, the shared Google-shaped types) and the text rules shared by the area, the stored free text and the model-written query. The picks input schema accepts either chip set. No db, no I/O.

## Context to read first
- `CLAUDE.md` (Stack & architecture → `src/lib/core/`)
- `.claude/features/real-places/spec.md`: R2, R8, R10, R12, R43, *Fixed lists*, AT2, AT12, AT16, AT52
- `.claude/features/real-places/plan.md` → *Fixed lists*, *Server logic → Pure core* (`places.ts`, `text-checks.ts`, `picks-input.ts`)
- `.claude/features/real-places/tasks/T01-verify-google-terms.md` → *Notes → Plan corrections* (type names)
- `src/lib/core/categories.ts`, `src/lib/core/picks-input.ts` (+ test), `src/lib/core/view.ts` (`Role`)

## Design (copied from plan.md)
**`src/lib/core/places.ts`**
```ts
export const PLACE_KINDS = ["restaurant", "bar", "cafe", "bowling_alley", "arcade", "escape_room", "park", "museum"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];
export type KindInfo = { emoji: string; art: Category; term: string; includedType: string | null;
  acceptedTypes: readonly string[]; searchOnlyTypes: readonly string[] };
export const KIND_INFO: Record<PlaceKind, KindInfo>;
export const PLACES_CHIP_IDS = ["eat", "drinks", "coffee", "games", "parks", "museums"] as const;
export type PlacesChipId = (typeof PLACES_CHIP_IDS)[number];
export const PLACES_CHIPS: Record<PlacesChipId, { label: string; kinds: readonly PlaceKind[]; fallback: readonly Category[] }>;
export const CHIP_SETS = ["classic", "places"] as const;
export type ChipSet = (typeof CHIP_SETS)[number];
export function chipIdsFor(chipSet: ChipSet): readonly string[];     // classic → CATEGORY_IDS; places → PLACES_CHIP_IDS
export function placeKindsFor(chips: readonly string[]): PlaceKind[]; // union of kinds of the places chip ids, in PLACE_KINDS order; others ignored
export function toCatalogueCategories(chips: readonly string[]): string[];
// places ids → union of their fallback categories; classic ids pass through; unknown dropped; deduplicated; CATEGORY_IDS order
export function kindForTypes(types: readonly string[], searchKind: PlaceKind | null): PlaceKind | null;
export function kindEmoji(kind: PlaceKind): string;
export function kindArt(kind: PlaceKind): Category;
export function chipLabel(id: PlacesChipId): string;
export type Bounds = { south: number; west: number; north: number; east: number };
export type LatLng = { lat: number; lng: number };
export type RawPlace = { id: string; name: string | null; types: string[]; location: LatLng | null;
  businessStatus: string | null; rating: number | null; ratingCount: number | null;
  priceLevel: 1 | 2 | 3 | 4 | null; priceCurrency: string | null; shortArea: string | null;
  photo: { name: string; authorName: string | null; authorUri: string | null } | null };
export type AreaCandidate = { id: string; types: string[]; viewport: Bounds | null };
export type TextSearchRequest = { textQuery: string; includedType: string | null; bounds: Bounds };
```
Kind table (`KIND_INFO`; T01 may correct type names):

| kind | emoji | art | term | includedType | acceptedTypes | searchOnlyTypes |
|---|---|---|---|---|---|---|
| restaurant | 🍜 | food-drink | `restaurant` | `restaurant` | `restaurant` | – |
| bar | 🍸 | food-drink | `bar` | `bar` | `bar`, `pub`, `wine_bar` | – |
| cafe | ☕ | chill | `cafe` | `cafe` | `cafe`, `coffee_shop` | – |
| bowling_alley | 🎳 | entertainment | `bowling alley` | `bowling_alley` | `bowling_alley` | – |
| arcade | 🕹️ | entertainment | `arcade` | null | `amusement_center` | – |
| escape_room | 🔐 | entertainment | `escape room` | null | – | `amusement_center`, `tourist_attraction` |
| park | 🌳 | outdoors | `park` | `park` | `park` | – |
| museum | 🖼️ | culture | `museum` | `museum` | `museum` | – |

`kindForTypes`: if `searchKind` is set and `types` intersects `acceptedTypes ∪ searchOnlyTypes` of `searchKind`, return `searchKind`; otherwise return the first kind in `PLACE_KINDS` order whose `acceptedTypes` intersect `types`; otherwise `null`.

Chips (`PLACES_CHIPS`):

| id | label | kinds | fallback |
|---|---|---|---|
| eat | Eat | restaurant | food-drink |
| drinks | Drinks | bar | food-drink |
| coffee | Coffee | cafe | chill |
| games | Games | bowling_alley, arcade, escape_room | entertainment, active |
| parks | Parks | park | outdoors |
| museums | Museums | museum | culture |

(The emojis shown on chips belong to the UI, `picks-form.tsx`, T16.)

**`src/lib/core/text-checks.ts`**
```ts
export function isContactLike(text: string): boolean;   // /@|http|www\./i.test(t) || /\p{Nd}{7,}/u.test(t)
export function hasControlChars(text: string): boolean; // /\p{Cc}/u
export const AREA_MIN = 2, AREA_MAX = 60;
export type AreaParse = { ok: true; area: string } | { ok: false; error: "empty" | "invalid" };
export function parseArea(raw: unknown): AreaParse;
// non-string → invalid; raw.length > 2000 → invalid; t = raw.trim(); "" → empty; t.length < 2 or > 60 → invalid;
// hasControlChars(t) or isContactLike(t) → invalid; else { ok: true, area: t }
export function keepableFreeText(text: string | null): string | null; // null/"" after trim → null; isContactLike → null; else the trimmed text
export const QUERY_MIN = 3, QUERY_MAX = 40, QUERY_MAX_WORDS = 6;
export function acceptQuery(raw: unknown): string | null;
// non-string → null; t = raw.trim(); "" → null; t.length (JS) in 3..40; t.split(/\s+/).length <= 6;
// /^[\p{L}\p{M}\p{N} '\-&,]+$/u.test(t); !isContactLike(t) → t; otherwise null
```
**`src/lib/core/picks-input.ts`** (changes):
- `categories: z.array(z.enum([...CATEGORY_IDS, ...PLACES_CHIP_IDS])).min(MIN_CHIPS).max(MAX_CHIPS).refine(distinct)`: a shape check that accepts either set. Everything else is unchanged (`TextSchema`, limits, `PicksState`).
- New `chipsMatchSet(categories: readonly string[], chipSet: ChipSet): boolean`: true iff every id is in `chipIdsFor(chipSet)`. The flow (T13) rejects a mismatch, so a session accepts only its own set (AT9, AT45).

## Files
- Create: `src/lib/core/places.ts`, `src/lib/core/places.test.ts`
- Create: `src/lib/core/text-checks.ts`, `src/lib/core/text-checks.test.ts`
- Modify: `src/lib/core/picks-input.ts`, `src/lib/core/picks-input.test.ts`

## Steps
1. Write the tests below; run them and see them fail.
2. Implement the two new modules and the `picks-input.ts` change.
3. `npx vitest run src/lib/core/places.test.ts src/lib/core/text-checks.test.ts src/lib/core/picks-input.test.ts`, then `npm test` and `npm run check`.

## Tests
`src/lib/core/places.test.ts`:
- "AT16: Eat, Drinks, Coffee": `placeKindsFor(["eat","drinks","coffee"])` → `["restaurant","bar","cafe"]`; `toCatalogueCategories(...)` → `["food-drink","chill"]`.
- "AT16: Games, Parks, Museums": kinds `["bowling_alley","arcade","escape_room","park","museum"]`; categories `["entertainment","active","outdoors","culture"]`.
- "AT16: every catalogue category is reachable": the union over all six chips equals `CATEGORY_IDS` (as a set).
- "classic ids pass through": `toCatalogueCategories(["chill","active","culture"])` → `["active","culture","chill"]` (`CATEGORY_IDS` order); unknown ids are dropped.
- "kindForTypes": `["japanese_restaurant","restaurant","food"]` → `restaurant`; `["pub"]` → `bar`; `["coffee_shop"]` → `cafe`; `["climbing_gym"]` → null; `["amusement_center"]` with `searchKind = null` → `arcade`; `["amusement_center"]` with `searchKind = "escape_room"` → `escape_room`; `["tourist_attraction"]` with `null` → null and with `"escape_room"` → `escape_room`; `["bar","restaurant"]` with `searchKind = "restaurant"` → `restaurant`, and with `null` → `restaurant` (first in `PLACE_KINDS` order).
- "tables are complete": every `PLACE_KINDS` entry has `KIND_INFO`; every chip's kinds are in `PLACE_KINDS`; the emojis equal the spec's (🍜 🍸 ☕ 🎳 🕹️ 🔐 🌳 🖼️); `chipLabel` gives Eat, Drinks, Coffee, Games, Parks, Museums.
- "chipIdsFor": classic → the 6 category ids; places → the 6 places ids.

`src/lib/core/text-checks.test.ts`:
- "AT2: parseArea": `""` and `"   "` → `{ ok: false, error: "empty" }`; `"P"`, a 61-char string, `"a@b.com"`, `"http://x"`, `"www.x.in"`, `"call 9876543210"`, `"Pune\u0007"` and `"Pu\nne"` → `invalid`; `"Go"` → ok `"Go"`; exactly 60 letters → ok; `"  Koregaon Park, Pune  "` → ok `"Koregaon Park, Pune"`; `42` and `null` → invalid; a 2001-char string → invalid.
- "isContactLike": true for `"x@y"`, `"HTTP"`, `"WWW.site"`, `"1234567"`, `"٠١٢٣٤٥٦"` (Arabic-Indic digits); false for `"123456"`, `"98765 43210"` (no 7-digit run), `"Koregaon Park"`.
- "AT12: keepableFreeText": `"call me 9876543210"`, `"me@x.com"`, `"see www.x.in"` → null; `"   "` and null → null; `"  Japanese food, somewhere cosy "` → `"Japanese food, somewhere cosy"`.
- "AT52: acceptQuery":
  - accepted: `"japanese restaurant"`;
  - rejected (null): `""`, `"ab"`, a 41-char query of letters and spaces, the 7-word `"a b c d e f g"` (padded to ≥ 3 chars), `"call 9876543210"`, `"me@x.com"`, `"www.x.in"`, `"http x"`, `"ramen\nbar"`, `"ramen <b>"`, `42`;
  - accepted: exactly 3 chars `"bar"`; exactly 40 chars of letters in ≤ 6 words; `"Café Mocha's & co"`; `"rooftop bar, terrace"`; `"ラーメン 店"`; `"  ramen  "` → `"ramen"`.

`src/lib/core/picks-input.test.ts` (keep every existing test; add):
- "AT9: places ids pass the shape check": `["eat","parks","museums"]` → success.
- "mixed sets pass the shape check but not chipsMatchSet": `["eat","chill","parks"]` → schema success; `chipsMatchSet(…, "places")` false; `chipsMatchSet(…, "classic")` false.
- "AT9/AT45: chipsMatchSet": `["eat","drinks","coffee"]` → places true / classic false; `["chill","active","culture"]` → classic true / places false.
- "AT9: 2 places chips rejected", "duplicate places chip rejected", "unknown id rejected" (`"cinema"`).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/places.test.ts src/lib/core/text-checks.test.ts src/lib/core/picks-input.test.ts` passes, and `npm test` passes
- [ ] One commit on the feature branch: `T03: core: places chips, kinds, shared types, text checks`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Using these anywhere outside `src/lib/core/` (T04 onwards).
- UI chip strings and emojis in `picks-form.tsx` (T16).
- Changing `selectDeck` or `buildParticipantDeck` (T13 maps chips there).

## Notes / blocked reason
