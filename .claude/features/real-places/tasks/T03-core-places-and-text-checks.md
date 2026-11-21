# T03: Core: places chips, kinds, shared types, text checks

Feature: real-places
Status: done
Model: sonnet
Depends on: T01b (must be `done`; apply its *Plan corrections* to the patterns)
Parallel group: B (with T02, T06, T16b; disjoint files)
Covers: AT2 (validation), AT9 (input shape), AT12 (keep rule), AT16, AT45 (classic chips), AT52 (query rule); R2, R8, R10 (a), R12, R43

## Goal
Pure modules for the places vocabulary (kinds with labels, chips, fallback mapping, ID/photo/host patterns, photo sizes, and the Google-shaped types for search results and fresh details) and the text rules shared by the area, the stored free text and the model-written query. The picks input schema accepts either chip set. No db, no I/O.

## Context to read first
- `CLAUDE.md` (Stack & architecture → `src/lib/core/`)
- `.claude/features/real-places/spec.md`: R2, R8, R10, R12, R18, R43, R45, *Fixed lists*, AT2, AT12, AT16, AT52
- `.claude/features/real-places/plan.md` → *Fixed lists*, *Server logic → Pure core* (`places.ts`, `text-checks.ts`, `picks-input.ts`)
- `.claude/features/real-places/tasks/T01b-verify-details-avatars-logo.md` → *Notes → Plan corrections* (patterns, hosts)
- `src/lib/core/categories.ts`, `src/lib/core/picks-input.ts` (+ test), `src/lib/core/view.ts` (`Role`)

## Design (copied from plan.md)
**`src/lib/core/places.ts`**
```ts
export const PLACE_KINDS = ["restaurant", "bar", "cafe", "bowling_alley", "arcade", "escape_room", "park", "museum"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];
export type KindInfo = { emoji: string; label: string; art: Category; term: string; includedType: string | null;
  acceptedTypes: readonly string[]; searchOnlyTypes: readonly string[] };
export const KIND_INFO: Record<PlaceKind, KindInfo>;
export const PLACES_CHIP_IDS = ["eat", "drinks", "coffee", "games", "parks", "museums"] as const;
export type PlacesChipId = (typeof PLACES_CHIP_IDS)[number];
export const PLACES_CHIPS: Record<PlacesChipId, { label: string; kinds: readonly PlaceKind[]; fallback: readonly Category[] }>;
export const CHIP_SETS = ["classic", "places"] as const;
export type ChipSet = (typeof CHIP_SETS)[number];
export function chipIdsFor(chipSet: ChipSet): readonly string[];     // classic → CATEGORY_IDS; places → PLACES_CHIP_IDS
export function placeKindsFor(chips: readonly string[]): PlaceKind[]; // union of kinds of the places chip ids, PLACE_KINDS order; others ignored
export function toCatalogueCategories(chips: readonly string[]): string[];
// places ids → union of fallback categories; classic ids pass through; unknown dropped; deduplicated; CATEGORY_IDS order
export function kindForTypes(types: readonly string[], searchKind: PlaceKind | null): PlaceKind | null;
export function kindEmoji(kind: PlaceKind): string;
export function kindArt(kind: PlaceKind): Category;
export function kindLabel(kind: PlaceKind): string;
export function chipLabel(id: PlacesChipId): string;

export const PLACE_ID_RE = /^[A-Za-z0-9_-]{1,300}$/;
export const PHOTO_NAME_RE = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;   // also ≤ 1000 chars where used (T01b)
export const AVATAR_HOST_RE = /^lh[3-6]\.googleusercontent\.com$/;
export const GOOGLE_LINK_HOST_RE = /^(?:[a-z0-9-]+\.)*google\.com$/;
export type PhotoSize = "card" | "row" | "avatar";
export const PHOTO_WIDTH: Record<PhotoSize, number> = { card: 800, row: 200, avatar: 64 };

export type Bounds = { south: number; west: number; north: number; east: number };
export type LatLng = { lat: number; lng: number };
/** One Text Search result, held in memory during the pool build only (R19, R29). */
export type RawPlace = { id: string; name: string | null; types: string[]; location: LatLng | null;
  businessStatus: string | null; rating: number | null; ratingCount: number | null; priceLevel: 1 | 2 | 3 | 4 | null };
export type AreaCandidate = { id: string; types: string[]; viewport: Bounds | null };
export type TextSearchRequest = { textQuery: string; includedType: string | null; bounds: Bounds };
/** One Place Details response, used for one response only and never stored (R45). URLs are raw from Google. */
export type PlaceDetails = { id: string | null; name: string | null; shortArea: string | null;
  rating: number | null; ratingCount: number | null; priceLevel: 1 | 2 | 3 | 4 | null; priceCurrency: string | null;
  photo: { name: string; authorName: string | null; authorUri: string | null; authorPhotoUri: string | null;
           googleMapsUri: string | null } | null };
```
Kind table (`KIND_INFO`; T01 corrections applied):

| kind | emoji | label | art | term | includedType | acceptedTypes | searchOnlyTypes |
|---|---|---|---|---|---|---|---|
| restaurant | 🍜 | Restaurant | food-drink | `restaurant` | `restaurant` | `restaurant` | – |
| bar | 🍸 | Bar | food-drink | `bar` | `bar` | `bar`, `pub`, `wine_bar` | – |
| cafe | ☕ | Café | chill | `cafe` | `cafe` | `cafe`, `coffee_shop` | – |
| bowling_alley | 🎳 | Bowling | entertainment | `bowling alley` | `bowling_alley` | `bowling_alley` | – |
| arcade | 🕹️ | Arcade | entertainment | `arcade` | `video_arcade` | `video_arcade`, `amusement_center` | – |
| escape_room | 🔐 | Escape room | entertainment | `escape room` | null | – | `amusement_center`, `tourist_attraction` |
| park | 🌳 | Park | outdoors | `park` | `park` | `park`, `city_park` | – |
| museum | 🖼️ | Museum | culture | `museum` | `museum` | `museum` | – |

`kindForTypes`: if `searchKind` is set and `types` intersects `acceptedTypes ∪ searchOnlyTypes` of `searchKind`, return `searchKind`; otherwise the first kind in `PLACE_KINDS` order whose `acceptedTypes` intersect `types`; otherwise `null`.

Chips (`PLACES_CHIPS`):

| id | label | kinds | fallback |
|---|---|---|---|
| eat | Eat | restaurant | food-drink |
| drinks | Drinks | bar | food-drink |
| coffee | Coffee | cafe | chill |
| games | Games | bowling_alley, arcade, escape_room | entertainment, active |
| parks | Parks | park | outdoors |
| museums | Museums | museum | culture |

(Chip emojis belong to the UI, `picks-form.tsx`, T16.)

**`src/lib/core/text-checks.ts`**
```ts
export function isContactLike(text: string): boolean;   // /@|http|www\./i.test(t) || /\p{Nd}{7,}/u.test(t)
export function hasControlChars(text: string): boolean; // /\p{Cc}/u
export const AREA_MIN = 2, AREA_MAX = 60;
export type AreaParse = { ok: true; area: string } | { ok: false; error: "empty" | "invalid" };
export function parseArea(raw: unknown): AreaParse;
// non-string → invalid; raw.length > 2000 → invalid; t = raw.trim(); "" → empty; t.length < 2 or > 60 → invalid;
// hasControlChars(t) or isContactLike(t) → invalid; else { ok: true, area: t }
export function keepableFreeText(text: string | null): string | null; // null/"" after trim → null; isContactLike → null; else trimmed
export const QUERY_MIN = 3, QUERY_MAX = 40, QUERY_MAX_WORDS = 6;
export function acceptQuery(raw: unknown): string | null;
// non-string → null; t = raw.trim(); "" → null; t.length (JS) in 3..40; t.split(/\s+/).length <= 6;
// /^[\p{L}\p{M}\p{N} '\-&,]+$/u.test(t); !isContactLike(t) → t; otherwise null
```
**`src/lib/core/picks-input.ts`** (changes):
- `categories: z.array(z.enum([...CATEGORY_IDS, ...PLACES_CHIP_IDS])).min(MIN_CHIPS).max(MAX_CHIPS).refine(distinct)`: a shape check accepting either set. Everything else unchanged.
- New `chipsMatchSet(categories: readonly string[], chipSet: ChipSet): boolean`: true iff every id is in `chipIdsFor(chipSet)`.

## Files
- Create: `src/lib/core/places.ts`, `src/lib/core/places.test.ts`
- Create: `src/lib/core/text-checks.ts`, `src/lib/core/text-checks.test.ts`
- Modify: `src/lib/core/picks-input.ts`, `src/lib/core/picks-input.test.ts`

## Steps
1. Write the tests below; see them fail.
2. Implement the two modules and the `picks-input.ts` change.
3. `npx vitest run src/lib/core/places.test.ts src/lib/core/text-checks.test.ts src/lib/core/picks-input.test.ts`, then `npm test` and `npm run check`.

## Tests
`src/lib/core/places.test.ts`:
- "AT16: Eat, Drinks, Coffee": `placeKindsFor(["eat","drinks","coffee"])` → `["restaurant","bar","cafe"]`; `toCatalogueCategories(...)` → `["food-drink","chill"]`.
- "AT16: Games, Parks, Museums": kinds `["bowling_alley","arcade","escape_room","park","museum"]`; categories `["entertainment","active","outdoors","culture"]`.
- "AT16: every catalogue category is reachable": the union over all six chips equals `CATEGORY_IDS` as a set.
- "classic ids pass through": `toCatalogueCategories(["chill","active","culture"])` → `["active","culture","chill"]`; unknown ids dropped.
- "kindForTypes":
  - `["japanese_restaurant","restaurant","food"]` → `restaurant`; `["pub"]` → `bar`; `["coffee_shop"]` → `cafe`; `["climbing_gym"]` → null;
  - `["video_arcade"]` → `arcade`; `["city_park"]` → `park`; `["garden"]` → null; `["art_gallery"]` → null;
  - `["amusement_center"]` with `null` → `arcade`; with `"escape_room"` → `escape_room`;
  - `["tourist_attraction"]` with `null` → null, with `"escape_room"` → `escape_room`;
  - `["bar","restaurant"]` with `"restaurant"` → `restaurant`, and with `null` → `restaurant`.
- "tables are complete": every `PLACE_KINDS` entry has `KIND_INFO`; every chip's kinds are in `PLACE_KINDS`; emojis 🍜 🍸 ☕ 🎳 🕹️ 🔐 🌳 🖼️ and labels Restaurant, Bar, Café, Bowling, Arcade, Escape room, Park, Museum in kind order (`kindLabel`); `KIND_INFO.arcade.includedType === "video_arcade"`; `chipLabel` gives Eat, Drinks, Coffee, Games, Parks, Museums.
- "chipIdsFor": classic → the 6 category ids; places → the 6 places ids.
- "patterns": `PLACE_ID_RE` accepts `"ChIJN1t_tDeuEmsRUsoyG83frY4"` and rejects `""`, `"a b"`, `"a/b"`, 301 chars; `PHOTO_NAME_RE` accepts `"places/ChIJx/photos/AbC-1_2"` and rejects `"places/x/photos/y/media"`, `"../x"`, `"places/x/photos/"`; `AVATAR_HOST_RE` accepts `lh3.googleusercontent.com` and rejects `evil.com`, `lh3.googleusercontent.com.evil.com`; `GOOGLE_LINK_HOST_RE` accepts `maps.google.com`, `www.google.com`, `google.com` and rejects `google.com.evil.com`, `notgoogle.com`.
- "PHOTO_WIDTH": card 800, row 200, avatar 64.

`src/lib/core/text-checks.test.ts`:
- "AT2: parseArea": `""`, `"   "` → `empty`; `"P"`, 61 chars, `"a@b.com"`, `"http://x"`, `"www.x.in"`, `"call 9876543210"`, `"Pune\u0007"`, `"Pu\nne"` → `invalid`; `"Go"` → ok; exactly 60 letters → ok; `"  Koregaon Park, Pune  "` → ok `"Koregaon Park, Pune"`; `42`, `null`, a 2001-char string → invalid.
- "isContactLike": true for `"x@y"`, `"HTTP"`, `"WWW.site"`, `"1234567"`, `"٠١٢٣٤٥٦"`; false for `"123456"`, `"98765 43210"`, `"Koregaon Park"`.
- "AT12: keepableFreeText": `"call me 9876543210"`, `"me@x.com"`, `"see www.x.in"`, `"   "`, null → null; `"  Japanese food, somewhere cosy "` → `"Japanese food, somewhere cosy"`.
- "AT52: acceptQuery":
  - accepted: `"japanese restaurant"`, `"bar"` (3), 40 letters in ≤ 6 words, `"Café Mocha's & co"`, `"rooftop bar, terrace"`, `"ラーメン 店"`, `"  ramen  "` → `"ramen"`;
  - null: `""`, `"ab"`, 41 chars, `"a b c d e f g"` (7 words), `"call 9876543210"`, `"me@x.com"`, `"www.x.in"`, `"http x"`, `"ramen\nbar"`, `"ramen <b>"`, `42`.

`src/lib/core/picks-input.test.ts` (keep all; add):
- "AT9: places ids pass the shape check": `["eat","parks","museums"]` → success.
- "mixed sets pass the shape check but not chipsMatchSet": `["eat","chill","parks"]` → success; `chipsMatchSet` false for both sets.
- "AT9/AT45: chipsMatchSet": `["eat","drinks","coffee"]` → places true / classic false; `["chill","active","culture"]` → classic true / places false.
- "AT9: 2 places chips rejected", "duplicate places chip rejected", "unknown id rejected" (`"cinema"`).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/places.test.ts src/lib/core/text-checks.test.ts src/lib/core/picks-input.test.ts` passes, and `npm test` passes
- [ ] One commit on the feature branch: `T03: core: places chips, kinds, shared types, text checks`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Using these outside `src/lib/core/` (T04 onwards). UI chip strings (T16). `selectDeck` / `buildParticipantDeck` (T13).

## Notes / blocked reason

Deviation: src/lib/flows/submit-picks.ts: widened the `claim` dep param from `Category[]` to `string[]` (and dropped the unused import) because the schema now accepts places chip ids; T13 owns the real handling. PHOTO_NAME_RE length cap (<=1000) is left to callers.
