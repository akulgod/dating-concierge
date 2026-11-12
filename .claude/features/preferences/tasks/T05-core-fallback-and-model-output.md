# T05: Core: fallback word matcher and model-output check

Feature: preferences
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04
Parallel group: C (with T06)
Covers: AT18, AT19, AT20, AT50 (fallback); AT37, AT39, AT40 (model output → ids)

## Goal
Two pure functions:
- `matchFreeText`, the word-matching fallback (R23);
- `resolveModelIds`, plus `ModelOutputSchema`, which turn a model's slug list into at most 5 active activity ids (R21).

## Context to read first
- `CLAUDE.md`
- `.claude/features/preferences/spec.md`: R21, R23, A2, A8; AT18–AT20, AT37, AT39, AT40, AT50
- `src/lib/core/catalogue.fixture.ts` (from T04: `CATALOGUE`, `byTitle`)
- `src/lib/core/results.ts` (style of a small pure core module)

## Design (copied from plan.md)
`src/lib/core/free-text.ts`:
```ts
export const MAX_TEXT_MATCHES = 5;
export const STOP_WORDS: ReadonlySet<string>;
export function matchFreeText(text: string, activities: readonly { id: string; title: string; position: number }[]): string[];
```
- Words come from splitting on `/[^\p{L}\p{N}]+/u` and dropping empties.
- Normalise a word:
  1. lowercase it;
  2. drop it if `length < 4`;
  3. drop it if it's in `STOP_WORDS` (checked on the lowercased word **before** stripping);
  4. otherwise strip **one** trailing `"s"` if present.
- Apply the **same** normalisation to each activity's title words. So "Spa" (3 letters) never matches, and "Cook something new" never matches on "something".
- An activity matches when any normalised text word equals any of its normalised title words.
- Return the matched ids in ascending `position` order (input order must not matter), at most `MAX_TEXT_MATCHES`.
- `STOP_WORDS` (exactly this list, in this module only): something, anything, nothing, everything, maybe, with, some, really, like, want, would, could, should, night, tonight, today, tomorrow, together, that, this, just, then, than, what, have, into, from, they, them, were, your, ours, also, very, more, much, kind, sort, thing, things, stuff, else, about, please, fancy, feel, feeling, mood, idea, ideas, time, weekend, evening, afternoon, morning.

`src/lib/core/model-output.ts`:
```ts
export const ModelOutputSchema = z.strictObject({ ids: z.array(z.string()) });
export function resolveModelIds(slugs: readonly string[], activeCatalogue: readonly { id: string; slug: string }[]): string[];
```
- Keep the model's order. Drop slugs that aren't in `activeCatalogue` (the caller passes **active** activities only, so retired ones drop out). Map each slug to its `id`, remove duplicates (first wins) and keep the first 5.
- Model-independent: nothing here names the model (`gpt-6-luna`, D11a) or its effort; those live only in T07's `LLM_MODEL`. T07's request schema also sets `maxItems: 5`, but `ModelOutputSchema` deliberately has **no** `.max(5)`: the server must still accept a longer list and keep the first 5 (AT40), so the cap doesn't depend on the provider honouring `maxItems`.

## Files
- Create: `src/lib/core/free-text.ts`, `src/lib/core/free-text.test.ts`, `src/lib/core/model-output.ts`, `src/lib/core/model-output.test.ts`

## Steps
1. Write both test files (below) and watch them fail.
2. Implement.
3. `npx vitest run src/lib/core/free-text.test.ts src/lib/core/model-output.test.ts`, then `npm test` and `npm run check`.

## Tests
`src/lib/core/free-text.test.ts`. Use `CATALOGUE` and `byTitle` from `./catalogue.fixture`; `ids(...titles)` maps titles to fixture ids.
- "AT18: 'Bowling!! maybe CLIMBING' matches Bowling and Indoor climbing" → `ids("Bowling", "Indoor climbing")`.
- "AT19: 'movies' matches Movie at the cinema (one trailing s ignored)" → `ids("Movie at the cinema")`.
- "AT19: 'the new spa' matches nothing (words under 4 letters)" → `[]`.
- "AT20: 'something fun with Sam, call 07700 900123' matches nothing" → `[]`.
- "AT50: seven activities named → first 5 in catalogue order": text `"karaoke hike climbing museum arcade picnic bowling"` → `ids("Bowling", "Picnic in the park", "Arcade", "Museum or gallery", "Indoor climbing")` (positions 1, 4, 5, 7, 9).
- "whole words only": `"bowl"` → `[]`; `"bowlingalley"` → `[]`.
- "case-insensitive": `"KARAOKE"` → `ids("Karaoke")`.
- "'games' matches Board game cafe": `"games"` → `ids("Board game cafe")`.
- "stop-word in a title never matches": `"something"` → `[]` (and doesn't match "Cook something new").
- "empty and punctuation-only text match nothing": `""`, `"!!! ..."` → `[]`.
- "result is in position order whatever the input order": pass `[...CATALOGUE].reverse()` with AT18's text → same result as AT18.
- "never more than 5": a text containing every title's first 4+ letter word → length 5.

`src/lib/core/model-output.test.ts`:
- "AT37: ['workshop'] → Try a class" → `[byTitle("Try a class").id]`.
- "AT39: drops unknown, duplicate and retired slugs": the catalogue is `CATALOGUE` minus `"museum"` (simulating retired); slugs `["bowling", "not-a-real-id", "bowling", "museum"]` → `[byTitle("Bowling").id]`.
- "AT40: keeps the first 5 of 8 valid slugs, in model order": slugs `["karaoke","bowling","hike","arcade","picnic","museum","theatre","spa-day"]` → the ids of the first 5, in that order.
- "valid empty list → []".
- "ModelOutputSchema accepts {ids: []} and {ids: ['x']}".
- "ModelOutputSchema rejects extra keys, a missing ids, non-string items": `{ids: [], note: "x"}`, `{activities: ["bowling"]}`, `{ids: [1]}` → each fails.

## Done when
- [ ] Both test files pass
- [ ] `npm test` and `npm run check` pass
- [ ] One commit on the feature branch: `T05: Core: fallback word matcher and model-output check`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Calling the model or any fetch (T07); logging (T07 logs fallbacks).
- selectDeck (T06).

## Notes / blocked reason
