# T04: Core: categories, picks input schema, log events, test catalogue

Feature: preferences
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none. The T01 gate is satisfied: T01 Part A is recorded and both of its stops were resolved by the user on 2026-11-12 (spec D9a, D11a). This task doesn't need T01's script (Part B).
Parallel group: B (with T03, and with T01's Part B, which touches only `scripts/` and `package.json`)
Covers: AT22 (server-side length rules), AT23 (chip validation), AT46 (whitespace → no text)

## Goal
Shared pure building blocks that later tasks import:
- the category ids;
- the Zod schema for a picks submission;
- the fixed log-event type and logger;
- a test-only copy of the 25-activity catalogue.

## Context to read first
- `CLAUDE.md` (`"use server"` files may only export async functions, so schemas live in `src/lib/core/`)
- `src/lib/core/swipe-input.ts`, `src/lib/core/swipe.test.ts` (pattern for a Zod input module and its test)
- `src/lib/core/code.ts` (`isValidCode`)
- `supabase/migrations/20261112085559_seed_activities.sql` (source for the fixture)

## Design (copied from plan.md)
`src/lib/core/categories.ts`:
```ts
export const CATEGORY_IDS = ["food-drink", "entertainment", "active", "outdoors", "culture", "chill"] as const;
export type Category = (typeof CATEGORY_IDS)[number];
```
`src/lib/core/picks-input.ts` (Zod; no `"use server"`):
- `MIN_CHIPS = 3`, `MAX_CHIPS = 6`, `MAX_TEXT_LENGTH = 200`, `MAX_RAW_TEXT_LENGTH = 2000`.
- `PicksInputSchema`: an object with:
  - `code`: string satisfying `isValidCode`.
  - `categories`: array of `z.enum(CATEGORY_IDS)`, length `MIN_CHIPS`..`MAX_CHIPS`, refined to "no duplicates". Any other value (e.g. `"nightlife"`), 2 values, 7 values or a duplicate fails.
  - `text`: accepts `string | null | undefined` (`null`/`undefined` → `""`). Any other type (number, object, a `File`) fails. Raw `.length > MAX_RAW_TEXT_LENGTH` fails. Then trim; trimmed `.length > MAX_TEXT_LENGTH` fails. Output: the trimmed string, or `null` if it's empty.
  - Length is JS `string.length`, the same unit as the textarea's `maxLength`.
- `export type PicksInput = z.output<typeof PicksInputSchema>` → `{ code: string; categories: Category[]; text: string | null }`.
- `export type PicksState = { error: string | null }` (the form state for `submitPicks`, T10/T11).

`src/lib/core/log-event.ts`:
```ts
export type LlmFailure = "no_key" | "timeout" | "network" | "rate_limit" | "quota" | "auth"
  | "server_error" | "http_error" | "invalid_response" | "refusal" | "truncated" | "empty";
export type LogEvent = `llm_fallback:${LlmFailure}` | "picks_failed" | "picks_match_failed"
  | "picks_fill_failed" | "deck_build_failed" | "deck_no_active" | "deck_stale_pick_resolved";
export function logEvent(event: LogEvent): void // exactly: console.warn(`[preferences] ${event}`)
```
Add a header comment: "The only logger for the preferences feature. Never log error objects, response bodies, prompts or user text (spec R8)."

`src/lib/core/catalogue.fixture.ts` (test data only; never imported by app code):
- `export type FixtureActivity = { id: string; slug: string; title: string; category: string; blurb: string; position: number; active: boolean }`.
- `export const CATALOGUE: readonly FixtureActivity[]`: all 25 seeded rows in position order, with `id = "id-" + slug` and `active: true`. Copy slug, title, category, blurb and position exactly from the seed migration (note: `karaoke` is `entertainment`).
- `export const byTitle = (title: string) => …` returns the fixture row with that title, or throws.

## Files
- Create: `src/lib/core/categories.ts`, `src/lib/core/picks-input.ts`, `src/lib/core/picks-input.test.ts`, `src/lib/core/log-event.ts`, `src/lib/core/catalogue.fixture.ts`

## Steps
1. Write `picks-input.test.ts` (below) and watch it fail.
2. Implement the four modules.
3. `npx vitest run src/lib/core/picks-input.test.ts`, then `npm test` and `npm run check`.

## Tests
`src/lib/core/picks-input.test.ts`. Base input: `good = { code: "abcdefghij12", categories: ["food-drink", "outdoors", "chill"], text: "" }`.
- "accepts 3 chips and no text" → success; output `text === null` (AT46).
- "accepts all 6 chips" → success.
- "AT23: rejects 2 chips" → fail.
- "AT23: rejects 7 values" (the 6 plus a repeated `"chill"`) → fail.
- "AT23: rejects a duplicated chip" `["chill","chill","active"]` → fail.
- "AT23: rejects an unknown value" `["food-drink","active","nightlife"]` → fail.
- "rejects non-array categories" (`"chill"`) → fail.
- "AT22: accepts exactly 200 chars after trimming" (`"  " + "a".repeat(200) + "  "`) → success; output length 200.
- "AT22: rejects 201 chars after trimming" → fail.
- "AT22/AT46: whitespace-only is no text" (`"   "`) → success with `text === null`.
- "null and undefined text mean no text" → both succeed with `text === null`.
- "trims text" (`"  bowling "` → `"bowling"`).
- "rejects raw text over 2000 chars even if mostly whitespace" (`" ".repeat(2001)`) → fail.
- "rejects non-string text" (`123`, `{}`) → fail.
- "rejects a bad code" (`"x!"`) → fail.
- Also in this file, `describe("logEvent")`: spy on `console.warn`; `logEvent("picks_failed")` calls it once with exactly `"[preferences] picks_failed"`. Restore the spy.
- Also: "fixture has 25 activities with unique ids and positions 1..25"; "every fixture category is in CATEGORY_IDS".

## Done when
- [ ] `npx vitest run src/lib/core/picks-input.test.ts` passes
- [ ] `npm test` and `npm run check` pass
- [ ] One commit on the feature branch: `T04: Core: categories, picks input schema, log events, test catalogue`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The fallback matcher and model output (T05), selectDeck (T06), any UI or action.
- Changing `activity-card.tsx`'s category labels.

## Notes / blocked reason
