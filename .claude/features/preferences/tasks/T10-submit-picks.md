# T10: submitPicks flow and Server Action

Feature: preferences
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04, T07, T08, T09
Parallel group: F (sequential)
Covers: AT21 (flow side), AT22, AT23, AT24, AT25, AT26, AT27, AT46, AT47, AT48 (only the text reaches the matcher)

## Goal
A tested flow `handlePicksSubmission` plus the `submitPicks` Server Action that wires it. Together they:
- validate the input;
- act only for view `picks`;
- claim the participant's picks row before any LLM work (at most one call per participant);
- match the free text (LLM + fallback);
- store only ids, then try to build the deck.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: `"use server"` exports, `redirect()` outside try/catch, cookie path, one gate)
- `src/app/s/[code]/actions.ts` (`joinSession`, `recordSwipe` patterns)
- `src/lib/session-view.ts`, `src/lib/core/view.ts` (T09)
- `src/lib/core/picks-input.ts`, `src/lib/core/log-event.ts` (T04); `src/lib/llm/server.ts` (T07); `src/lib/db/picks.ts`, `src/lib/db/catalogue.ts`, `src/lib/ensure-session-deck.ts` (T08)
- `.claude/features/preferences/spec.md`: R3–R8, R22, R25, R26

## Design (copied from plan.md)
`src/lib/flows/submit-picks.ts`: no `server-only`, no db imports.
```ts
export type SubmitPicksDeps = {
  loadView(code: string): Promise<{ view: View; sessionId: string | null; participantId: string | null }>;
  claim(participantId: string, categories: Category[], pending: boolean): Promise<"claimed" | "exists">;
  matchInterests(text: string): Promise<string[]>;
  fill(participantId: string, matchedIds: string[]): Promise<void>;
  ensureDeck(sessionId: string): Promise<void>;
  log(event: LogEvent): void;
};
export type SubmitPicksOutcome = "invalid" | "failed" | "done";
export async function handlePicksSubmission(
  deps: SubmitPicksDeps,
  raw: { code: unknown; categories: unknown; text: unknown },
): Promise<SubmitPicksOutcome>;
```
1. `PicksInputSchema.safeParse(raw)`. On failure → `"invalid"`, with **no** dependency called (no load, no store, no LLM).
2. In a `try`:
   - `v = await deps.loadView(code)`. If `v.view !== "picks"`, or `!v.participantId` or `!v.sessionId` → return `"done"`. The action redirects, and the link shows full / expired / join / waiting_picks.
   - `await deps.claim(participantId, categories, text !== null)`; `"exists"` → return `"done"` (first submission wins; no LLM call; nothing changed).

   `catch` → `deps.log("picks_failed")`, return `"failed"`. Never log the error.
3. If `text !== null`:
   - `let ids: string[]`; try `ids = await deps.matchInterests(text)`, catch → `log("picks_match_failed")`, `ids = []`;
   - try `await deps.fill(participantId, ids)`, catch → `log("picks_fill_failed")`.
4. try `await deps.ensureDeck(sessionId)`, catch → `log("deck_build_failed")`.
5. Return `"done"`.

`matchInterests` is called with **exactly one argument**, the trimmed text. Chips, ids and the code never reach it (R26).

`src/app/s/[code]/actions.ts`, new export:
```ts
export async function submitPicks(code: string, _prev: PicksState, formData: FormData): Promise<PicksState>
```
- `const outcome = await handlePicksSubmission(deps, { code, categories: formData.getAll("category"), text: formData.get("text") });`
- `outcome === "done"` → `redirect(\`/s/${code}\`)`. Outside any try/catch; `code` was validated by the schema when the outcome is `done`.
- otherwise → `return { error: "Something went wrong. Try again?" }`.
- deps (a module-level `const`, not exported, since `"use server"` files may only export async functions):
  - `loadView: async (c) => { const s = await loadSessionView(c, { skipShare: true }); return { view: s.view, sessionId: s.session?.id ?? null, participantId: s.caller?.id ?? null }; }`. `skipShare: true` gives a creator with no guest `picks`, not `share`.
  - `claim: claimPicks`, `fill: fillMatchedIds`, `ensureDeck: ensureSessionDeck`, `log: logEvent`.
  - `matchInterests: async (text) => matchInterestsWithEnv(text, await listActiveCatalogue())`.
- Doc comment: "Save picks once (preferences R3–R8, R25). Acts only when resolveView says 'picks'. Never logs errors or text."

## Files
- Create: `src/lib/flows/submit-picks.ts`, `src/lib/flows/submit-picks.test.ts`
- Modify: `src/app/s/[code]/actions.ts`

## Steps
1. Write `submit-picks.test.ts` (below) and watch it fail.
2. Implement the flow, then the action.
3. `npx vitest run src/lib/flows/submit-picks.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/flows/submit-picks.test.ts`. A fake deps factory `fake({ view = "picks" })` with:
- `calls` counters for each dep;
- a `claimed: Map<participantId, {categories, pending}>`. `claim` does `await Promise.resolve()`, then checks and sets synchronously, like on-conflict-do-nothing;
- `matchInterests` records its argument list and returns `["id-bowling"]`;
- `fill` records `(pid, ids)`;
- `ensureDeck` records calls;
- `log` records events.

`loadView` returns `{ view, sessionId: "s1", participantId: "p1" }`, or the visitor shape `{ view, sessionId: "s1", participantId: null }` for `join`/`full`. `raw = { code: "abcdefghij12", categories: ["food-drink","outdoors","chill"], text: "Bowling!!" }`.

Console spies on `log`/`info`/`warn`/`error`; `allLogged()` as in T07.
- "happy path with text": the outcome is `done`; claim is called with `("p1", [...], true)`; `matchInterests` is called once with exactly `["Bowling!!"]` (one argument, AT48); fill is called with `("p1", ["id-bowling"])`; `ensureDeck("s1")` is called once.
- "AT46: no text → claim with pending=false, no LLM": `text: "   "` → claim `pending === false`; `matchInterests` 0 calls; fill 0 calls; ensureDeck 1.
- "AT22: 201 chars after trim → invalid, no deps called" (`loadView`, `claim` and `matchInterests` all 0).
- "AT22: exactly 200 chars → done, matchInterests gets the 200-char string".
- "AT23: 2 chips / 7 values / duplicate / 'nightlife' → invalid, no deps called" (4 cases).
- "AT24: second submission with different chips and text → done, no LLM, stored picks unchanged". Submit `raw`, then `{ categories: ["culture","chill","active"], text: "karaoke" }`: `claimed.get("p1")` keeps the first categories; `matchInterests` total calls 1; fill total calls 1.
- "AT47: 5 concurrent submissions from one participant → at most 1 LLM call". `Promise.all` of 5 → `matchInterests` calls `=== 1`; all outcomes `done`.
- "AT47: both participants concurrently → at most 2 LLM calls": two participant ids × 5 concurrent each → `matchInterests` calls `=== 2`.
- "AT25: full → done, nothing stored, no LLM": `view: "full"` → claim 0, `matchInterests` 0, ensureDeck 0.
- "AT26: expired → done, nothing stored, no LLM": `view: "expired"`, same assertions.
- "AT27: participant of another session is a visitor here": `view: "join"`, `participantId: null`, same assertions.
- "already waiting_picks or swipe → done, nothing stored": `view: "waiting_picks"`, then `"swipe"`.
- "claim throws → failed, logs picks_failed only": claim rejects with `new Error("db down: Bowling!!")` → outcome `failed`; log events `["picks_failed"]`; `allLogged()` doesn't contain "Bowling".
- "loadView throws → failed".
- "fill throws → still done; logs picks_fill_failed; ensureDeck still called".
- "matchInterests throws → done; fill gets []; logs picks_match_failed".
- "ensureDeck throws → still done; logs deck_build_failed".
- "AT21: the text never reaches logs or any dep except matchInterests". With text `"call me on 07700 900123"`, run the happy path and every failure path above, then check:
  - `allLogged()` and the recorded log events contain no `"07700"`;
  - the arguments recorded for `claim`, `fill`, `ensureDeck` and `loadView` (stringified) contain no `"07700"`.

`submitPicks` itself (Server Action) is covered by the manual checks in T11–T13. Type-check that it has the `useActionState` signature `(prev: PicksState, formData: FormData)` once bound.

## Done when
- [ ] `npx vitest run src/lib/flows/submit-picks.test.ts` passes
- [ ] `npm test` and `npm run check` pass
- [ ] `grep -n "console\." src/lib/flows/submit-picks.ts` finds nothing (logging only via `deps.log`)
- [ ] One commit on the feature branch: `T10: submitPicks flow and Server Action`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The picks form UI (T11). Page rendering and the repair on load (T12). `createSession` (T13).
- Changing `recordSwipe`/`finishSwiping` (T12).

## Notes / blocked reason
