# T05: Wire session id, DB writer and `after()`

Feature: llm-call-log
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01, T04
Covers: AT1 (through the submit flow), AT5 (flow level), AT14 (return value), AT21 (flow level, preferences AT21 edit 2), AT22, AT27

## Goal
With `LLM_CALL_LOG=on`, a real picks submission writes one `llm_calls` row after the response, through `after()`:
- `handlePicksSubmission` passes the session id down;
- `actions.ts` forwards it;
- `server.ts`, the only reader of the switch, builds the recorder;
- `src/lib/db/llm-calls.ts` inserts the row.

With the switch off, nothing touches the database.

## Context to read first
- `CLAUDE.md` (Next 16 gotchas: `server-only` in Vitest, logging rules; Stack: `src/lib/llm/server.ts` is the only `OPENAI_API_KEY` reader)
- `.claude/features/llm-call-log/spec.md` (R1, R5, R6, R9, R10, R18; *Test notes* edit 2)
- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`
- `src/lib/flows/submit-picks.ts`, `src/lib/flows/submit-picks.test.ts`
- `src/app/s/[code]/actions.ts` (`picksDeps`, `submitPicks`)
- `src/lib/llm/server.ts`, `src/lib/llm/interpret.ts`
- `src/lib/flows/llm-call-log.ts` (T04), `src/lib/core/llm-call-log.ts` (T02)
- `src/lib/db/client.ts`, `src/lib/db/picks.ts` (db module style), `src/lib/database.types.ts` (T01: `llm_calls` Insert type, `Json`)

## Design (copied from plan.md)
**`src/lib/db/llm-calls.ts`** (new):
```ts
import "server-only";
/** Insert one llm_calls row. Never logs. Throws only a fixed Error("llm_calls insert failed") — never the PostgrestError (its details quote the row). */
export async function insertLlmCall(row: LlmCallRow, signal: AbortSignal): Promise<void>;
// db().from("llm_calls").insert({ model: row.model, outcome: row.outcome, latency_ms: row.latencyMs,
//   session_hash: row.sessionHash, request: row.request as Json, response: row.response,
//   chosen_slugs: row.chosenSlugs }).abortSignal(signal)
// if (error) throw new Error("llm_calls insert failed"). Also wrap the await in try/catch and rethrow the same fixed Error for thrown aborts/network errors.
```
- Insert only. No `.select()`, no reads, no other function in this file.

**`src/lib/flows/submit-picks.ts`:**
- `SubmitPicksDeps.matchInterests(text: string, sessionId: string): Promise<string[]>`.
- In `handlePicksSubmission`, call `deps.matchInterests(text, sessionId)` with the `sessionId` from `loadView`. Nothing else changes.
- Update the doc comment: "…match the free text (passing the session id for the optional llm-call-log), store ids only…".

**`src/app/s/[code]/actions.ts`** (`picksDeps` only):
```ts
matchInterests: async (text, sessionId) => matchInterestsWithEnv(text, await listActiveCatalogue(), sessionId),
```
This edit is mandatory. A one-argument lambda still typechecks and would silently drop the id.

**`src/lib/llm/server.ts`:**
```ts
import "server-only";
import { after } from "next/server";
// + imports: logEvent, llmCallRecorder, insertLlmCall, matchInterests, LlmCatalogueEntry
// Server-only. Never NEXT_PUBLIC_. OPENAI_API_KEY and LLM_CALL_LOG are read only here.
// LLM_CALL_LOG: logs only when exactly "on" (llm-call-log R9). Not set in CI, cloud sessions or Preview.
export function matchInterestsWithEnv(
  text: string,
  catalogue: readonly LlmCatalogueEntry[],
  sessionId: string,
): Promise<string[]> {
  return matchInterests(text, catalogue, {
    apiKey: process.env.OPENAI_API_KEY,
    fetch: globalThis.fetch,
    record: llmCallRecorder(process.env.LLM_CALL_LOG, sessionId, {
      schedule: (task) => after(task),
      write: insertLlmCall,
      log: logEvent,
    }),
  });
}
```
- `after` runs the task after the response (including after `redirect()`) and maps to Vercel `waitUntil`. The flow already guarantees the task never rejects and gives up after 5 s.

## Files
- Create: `src/lib/db/llm-calls.ts`
- Modify: `src/lib/flows/submit-picks.ts`, `src/lib/flows/submit-picks.test.ts`, `src/lib/llm/server.ts`, `src/app/s/[code]/actions.ts`

## Steps
1. Edit `src/lib/flows/submit-picks.test.ts` as below and see the new and changed tests fail.
2. Change `SubmitPicksDeps` and `handlePicksSubmission`.
3. Create `src/lib/db/llm-calls.ts` and update `server.ts` and `actions.ts`.
4. `npm run check`, `npm test`, `npm run build`.
5. Manual smoke (below), if local Supabase and an `OPENAI_API_KEY` are available. Otherwise leave it to T07 and say so in Notes.

## Tests
File `src/lib/flows/submit-picks.test.ts`.

Changes to existing tests (signature only, same intent):
- "happy path with text": `expect(f.calls.match).toEqual([["Bowling!!", "s1"]])`.
- "AT22: exactly 200 chars -> done": `expect(f.calls.match).toEqual([[text, "s1"]])`.
- Rename `"AT21: the text never reaches logs or any dep except matchInterests"` to `"AT21 (LLM_CALL_LOG off): the text never reaches logs or any dep except matchInterests"`. Keep its body unchanged.

New tests:
- Add a composed-deps helper in the test file. It replaces `deps.matchInterests` with `(text, sid) => matchInterests(text, CATALOGUE, { apiKey: "test-key", fetch: stub.fetch, record: llmCallRecorder(sw, sid, logDeps) })`, where:
  - `stub` answers `ok('{"ids":["bowling"]}')`, copying the stub helpers from `src/lib/llm/interpret.test.ts`;
  - `logDeps` is `{ schedule: (t) => void tasks.push(t()), write: vi.fn(async () => {}), log: (e) => void logEvents.push(e) }`;
  - `sw` is the switch value, passed explicitly. Never set `process.env.LLM_CALL_LOG`.
  - Its `loadView` returns `{ view: "picks", sessionId: S1, participantId: P1 }` with `S1 = "eeeeeeee-0000-0000-0000-000000000001"`, `P1 = "dddddddd-0000-0000-0000-0000000000a1"`, and `H1` = T02's vector 1.
- **"llm-call-log: matchInterests gets the session id from loadView"**:
  - Use the default fake.
  - `f.calls.match[0]` equals `["Bowling!!", "s1"]`.
  - In the existing "AT47: both participants concurrently" setup, both calls receive `"s1"`.
- **"AT21 (LLM_CALL_LOG off): the log writer is never called"** (preferences AT21 edit 2):
  - Composed with `sw = undefined`, then with `sw = "off"`, and text `"call me on 07700 900123"`.
  - The result is `"done"`.
  - `logDeps.write` and `tasks` are empty.
  - The existing AT21 checks still hold: `events`/`logEvents` and `JSON.stringify` of the `claim`/`fill`/`ensureDeck`/`loadView` calls don't contain `"07700"`, and `allLogged()` doesn't contain `"07700"`.
- **"llm-call-log AT5/AT21/AT27 (on): one row with the text and hash, nothing else leaks"**:
  - Composed with `sw = "on"`, text `"call me on 07700 900123"` and `raw.code = "abcdefghij12"`.
  - The result is `"done"`. Then `await Promise.all(tasks)`.
  - Exactly one `write`. Its row has:
    - `row.sessionHash === H1`;
    - `row.request.messages[1].content === "call me on 07700 900123"`;
    - `JSON.stringify(row)` without `S1`, `P1` or `"abcdefghij12"`.
  - `fill` was called with `[P1, [byTitle("Bowling").id]]`.
  - `JSON.stringify(result)`, `f.events`, `logEvents` and `allLogged()` contain neither `H1` nor `"07700"` (AT14 return-value part, AT27).
- **"llm-call-log AT22: blank text with switch on → no OpenAI call, no row (%j)"**:
  - `it.each(["", "   ", "\n\t ", null])` as `raw.text`, composed with `sw = "on"`.
  - The result is `"done"`.
  - `stub.calls` has length 0, `logDeps.write` was not called and `tasks` is empty.
- **"llm-call-log R6: write failure doesn't change the submission"**:
  - Composed with `sw = "on"` and `logDeps.write` rejecting.
  - The result is `"done"` and `fill` gets the same ids as the switch-off run.
  - `logEvents` is `["llm_log_failed"]`.

Manual smoke (put it in the PR via T07 if you skip it here):
1. With local Supabase running and the migration applied, set `LLM_CALL_LOG=on` and a real `OPENAI_API_KEY` in `.env.local` (the user edits it; agents can't read it). Run `npm run dev`.
2. Create a session, submit picks with text "bowling or karaoke".
   - Expected: you land on the next screen as usual.
3. Run `psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -c "select outcome, latency_ms, left(session_hash,8), request->'messages'->1->>'content' from llm_calls order by created_at desc limit 1;"`.
   - Expected: one row, outcome `ok` (or a fallback reason), the text, and an 8-char hash prefix.
4. Unset `LLM_CALL_LOG`, restart, and submit again in a new session.
   - Expected: no new row.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/submit-picks.test.ts` passes; `npm test` passes; `npm run build` passes
- [ ] `git grep -n 'process.env.LLM_CALL_LOG' -- src` lists only `src/lib/llm/server.ts` (T04's scan test also checks this)
- [ ] `git grep -n 'next/server' -- src/lib/flows src/lib/llm/interpret.ts` prints nothing
- [ ] One commit on the feature branch: `T05: Wire session id, DB writer and after()`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Cleanup script (T06), CLAUDE.md, `.env.example` and the preferences spec edits (T07).
- Any UI or copy change.
- Reading `llm_calls` from the app, ever.

## Notes / blocked reason
- Manual smoke not run (no OPENAI_API_KEY available to agents); left to T07.
- `git grep next/server` on `src/lib/flows` matches only comments in T04's `llm-call-log.ts` (no import). `process.env.LLM_CALL_LOG` also appears in T04's test file, besides `server.ts`.
- In the new tests the write mock uses `(...args)` + `void args` to avoid unused-var lint warnings.
