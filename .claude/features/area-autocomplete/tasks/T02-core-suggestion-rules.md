# T02: Core suggestion rules and log names

Feature: area-autocomplete
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01
Parallel group: B (with T03)
Covers: AT4 (rule), AT5 (filter), AT6, AT11, AT21 (announcement text)

## Goal
Pure rules for which text may be sent for suggestions, which Google predictions may be shown, what a pick fills in, the announcement text and the reply schema. Also two new fixed `LogEvent` names.

## Context to read first
- `CLAUDE.md` (core rules live in `src/lib/core/`; `logEvent` fixed names)
- `src/lib/core/text-checks.ts` (`parseArea`, `isContactLike`, `hasControlChars`, `AREA_MAX`)
- `src/lib/core/place-search.ts` (`AREA_ACCEPTED_TYPES`, `AREA_PRECISE_TYPES`)
- `src/lib/core/places.ts` (`PLACE_ID_RE`)
- `src/lib/core/log-event.ts`
- `src/lib/core/text-checks.test.ts` (test style)
- T01 *Notes → Plan corrections* (apply any that touch this task)

## Design (copied from plan.md)
File `src/lib/core/area-suggest.ts`:
```ts
export const SUGGEST_MIN_CHARS = 3;
export const SUGGEST_MAX_CHARS = 60; // = AREA_MAX
export const SUGGEST_DEBOUNCE_MS = 300;
export const SUGGEST_LIMIT = 5;
export const SUGGEST_MAX_REQUESTS = 15;
export const SUGGEST_MAX_FAILURES = 3;
export const AREA_SUGGEST_PATH = "/area-suggestions";
export const AREA_TEXT_HEADER = "x-area-text";
export const AREA_TEXT_HEADER_MAX = 1000;

export type RawPrediction = { placeId: string; types: string[]; main: string | null; secondary: string | null };
export type AreaSuggestion = { main: string; secondary: string | null; placeId: string };
export type SuggestReply = { suggestions: AreaSuggestion[]; unavailable?: true };

export function suggestableText(raw: string): string | null;
export function fillTextFor(s: { main: string; secondary: string | null }): string | null;
export function filterPredictions(raw: readonly RawPrediction[]): AreaSuggestion[];
export function announceCount(n: number): string;
export const SuggestReplySchema; // zod, strict
```
Rules:
- `suggestableText(raw)`: `t = raw.trim()`; null if `t.length < 3` or `t.length > 60` or `hasControlChars(t)` or `isContactLike(t)`; else `t`.
- `fillTextFor({ main, secondary })`: candidates in order: (1) if `secondary` is a non-empty string, `` `${main}, ${secondary}` `` when its length ≤ 60; (2) `main` when its length ≤ 60. Return the first candidate `c` where `parseArea(c)` deep-equals `{ ok: true, area: c }`; else null.
- `filterPredictions(raw)`: keep, in input order, each prediction where all hold:
  - `PLACE_ID_RE.test(placeId)`;
  - `main` is a non-empty string with `main.length <= 60`;
  - no type is in `AREA_PRECISE_TYPES` and at least one type is in `AREA_ACCEPTED_TYPES`;
  - `fillTextFor({ main, secondary })` is non-null;
  - the placeId hasn't appeared earlier.

  Then take the first `SUGGEST_LIMIT`. Map each to exactly `{ main, secondary: secondary === "" ? null : secondary, placeId }`, with the text unchanged (no trim, no case change).
- `announceCount(0)` = `"No suggestions"`, `(1)` = `"1 suggestion available"`, `(n)` = `` `${n} suggestions available` ``.
- `SuggestReplySchema = z.object({ suggestions: z.array(z.object({ main: z.string().min(1).max(60), secondary: z.string().max(300).nullable(), placeId: z.string().regex(PLACE_ID_RE) }).strict()).max(5), unavailable: z.literal(true).optional() }).strict()`. Export the inferred type as `SuggestReply` (or assert it matches the hand-written type).

`src/lib/core/log-event.ts`: add `"area_suggest_failed"` and `"area_id_lookup_failed"` to the `LogEvent` union. No other change.

## Files
- Create: `src/lib/core/area-suggest.ts`, `src/lib/core/area-suggest.test.ts`
- Modify: `src/lib/core/log-event.ts`

## Steps
1. Write the tests below; run `npx vitest run src/lib/core/area-suggest.test.ts` and see them fail.
2. Implement `area-suggest.ts` importing the existing helpers (don't copy the regexes or type lists).
3. Add the two log names.
4. `npm run check`, `npm test`.

## Tests
File `src/lib/core/area-suggest.test.ts`. Helper `p(over)` builds a `RawPrediction` with defaults `{ placeId: "ChIJkp1", types: ["sublocality_level_1", "sublocality", "political", "geocode"], main: "Koregaon Park", secondary: "Pune, Maharashtra, India" }`.

`suggestableText`:
- "AT1/AT2: under 3 trimmed chars is refused": `"Ko"`, `"  Pu  "`, `""` → null; `"Pun"` → `"Pun"`; `"  Kore "` → `"Kore"`.
- "AT4: over 60 is refused": `"a".repeat(61)` → null; `"a".repeat(60)` → that string.
- "AT4: contact-like is refused": `"a@b"`, `"www.pune"`, `"http pune"`, `"HTTP"`, `"call 9876543"` (7 digits) → null; `"Sector 123456"` (6 digits) → `"Sector 123456"`.
- "AT4: control characters are refused": `"Pu\u0000ne"`, `"Pu\u0007ne"`, `"Pu\nne"` → null.

`fillTextFor`:
- "AT10: main plus secondary when it fits": `{ main: "Koregaon Park", secondary: "Pune, Maharashtra, India" }` → `"Koregaon Park, Pune, Maharashtra, India"`.
- "no secondary": `{ main: "Pune", secondary: null }` → `"Pune"`; `{ main: "Pune", secondary: "" }` → `"Pune"`.
- "AT11: 70-char full text falls back to main": main of 20 chars, secondary of 48 chars (full = 70) → the main text.
- "AT11: main over 60 → null": main `"a".repeat(61)` → null.
- "full text that fails parseArea falls back to main": secondary `"Tower 1234567"` → main.
- "main with surrounding spaces → null" (`parseArea` would trim it, so it isn't equal): `{ main: " Pune", secondary: null }` → null.

`filterPredictions`:
- "AT5: only area types pass": input in order: street address (`types: ["street_address", "geocode"]`), restaurant (`["restaurant", "food", "point_of_interest", "establishment"]`), postal code (`["postal_code", "geocode"]`), plus code (`["plus_code"]`), route (`["route", "geocode"]`), neighbourhood (`["neighborhood", "political", "geocode"]`, placeId `"N1"`) → `[{ main, secondary, placeId: "N1" }]`.
- "AT5: a precise type wins over an accepted one": `["locality", "establishment"]` → dropped.
- "R3: a type that's neither accepted nor precise is dropped": `["country", "political"]`, `["administrative_area_level_1", "political"]` → dropped.
- "AT6: 9 predictions → first 5, Google order": 9 valid with placeIds `P1`…`P9` → placeIds `P1`…`P5`.
- "AT6: filtering happens before the cap": `P1`, then 3 restaurants, then `P2`…`P7` → `P1`…`P5`.
- "AT6: exactly three keys": `Object.keys(result[0]).sort()` equals `["main", "placeId", "secondary"]`; no `types`.
- "R2: text unedited": main `"koregaon PARK"` and secondary `"Pune,  India"` come out byte-identical.
- "empty secondary becomes null".
- "AT11: main over 60 is dropped".
- "drops a bad placeId": `"bad id"`, `""`, `"x".repeat(301)` → dropped.
- "drops null or empty main".
- "drops duplicate placeIds, keeps the first".
- "drops when fillTextFor is null".
- "empty input → []".

`announceCount`:
- "AT21: counts": 0 → `"No suggestions"`, 1 → `"1 suggestion available"`, 5 → `"5 suggestions available"`.

`SuggestReplySchema`:
- "accepts a valid reply" with 0 and with 5 suggestions, and `{ suggestions: [], unavailable: true }`.
- "rejects extra keys": a suggestion with `types: []` → fail; a top-level `lat` → fail; `unavailable: false` → fail; 6 suggestions → fail; a bad placeId → fail.

## Done when
- [x] `npm run check` passes
- [x] `npx vitest run src/lib/core/area-suggest.test.ts` passes; `npm test` green
- [x] One commit on the feature branch: `T02: Core suggestion rules and log names`
- [x] This file's `Status:` is `done` (or `blocked` with the reason below)

## Out of scope
- The keyboard reducer (T03), the Google client (T04), the endpoint (T06).

## Notes / blocked reason
Done as designed. No plan corrections applied (none from T01 touch this task). `SuggestReply` type is inferred from the schema. No files outside the list were touched.
