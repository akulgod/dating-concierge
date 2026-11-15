# T04: Best-effort recorder flow (`llmCallRecorder`)

Feature: llm-call-log
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T03
Covers: AT1 (composed), AT4 (composed), AT5 (row level), AT6, AT7, AT8, AT9, AT11, AT12, AT17, AT23, AT27

## Goal
`src/lib/flows/llm-call-log.ts` exports `llmCallRecorder`.
- When the switch is not exactly `on`, it returns `undefined` and touches nothing.
- Otherwise it returns a recorder that adds the session hash and hands a never-rejecting, time-boxed write task to an injected `schedule`.
- Failures become exactly one `llm_log_failed` event and nothing else.

All of it is proven with fakes, including composed runs through the real `matchInterests`.

## Context to read first
- `CLAUDE.md` (`src/lib/flows/` rules: dependency-injected, no `server-only`, db or `next/server` imports; Next 16 gotchas on logging)
- `.claude/features/llm-call-log/spec.md` (R5–R7, R9, R16, R18; AT6–AT9, AT11, AT12, AT17, AT23, AT27)
- `src/lib/core/llm-call-log.ts` (T02), `src/lib/core/log-event.ts`
- `src/lib/llm/interpret.ts` (T03: `record`, `now` options) and `src/lib/llm/interpret.test.ts` (stub helpers to copy)
- `src/lib/core/catalogue.fixture.ts` (`CATALOGUE`, `byTitle`)
- `src/app/design-system-scan.test.ts` (pattern for scanning source files with `readdirSync(dir, { recursive: true })`)

## Design (copied from plan.md)
```ts
import type { LogEvent } from "@/lib/core/log-event";
import type { LlmCallRecord, LlmCallRow } from "@/lib/core/llm-call-log";

export const LLM_LOG_WRITE_TIMEOUT_MS = 5000;

export type LlmCallLogDeps = {
  schedule(task: () => Promise<void>): void;                 // production: after() from next/server
  write(row: LlmCallRow, signal: AbortSignal): Promise<void>; // production: insertLlmCall
  log(event: LogEvent): void;                                  // production: logEvent
};

/** undefined unless isLlmCallLogOn(switchValue): then nothing is computed and no dep is touched (R9, AT11, AT17). */
export function llmCallRecorder(
  switchValue: string | undefined,
  sessionId: string,
  deps: LlmCallLogDeps,
): ((call: LlmCallRecord) => void) | undefined;
```
Behaviour:
1. If `!isLlmCallLogOn(switchValue)`, return `undefined`.
2. `const sessionHash = sessionIdHash(sessionId)`, once per recorder.
3. **The recorder** `(call) => { try { deps.schedule(() => writeOnce({ ...call, sessionHash })); } catch { deps.log("llm_log_failed"); } }`. It never throws and never awaits.
4. **`writeOnce(row)`** (private, async) **never rejects**. Next logs rejected `after()` callbacks, and a Postgres check-constraint error's detail quotes the whole failing row, including the text and the hash.
   - Create an `AbortController`.
   - Start `setTimeout(LLM_LOG_WRITE_TIMEOUT_MS)`, which resolves a `"timeout"` promise.
   - Start the write inside a `try`: `deps.write(row, controller.signal).then(() => "ok", () => "failed")`. A synchronous throw counts as `"failed"`. The `.then(ok, fail)` handlers mean a late rejection after the timeout is never unhandled.
   - `const outcome = await Promise.race([writeP, timeoutP])`.
   - `clearTimeout` as soon as the race settles, so a fast write doesn't keep the invocation alive for 5 s.
   - On `"timeout"`, call `controller.abort()`.
   - On `"failed"` or `"timeout"`, call `deps.log("llm_log_failed")` exactly once.
   - The whole body sits in `try/catch`; the catch logs `llm_log_failed` (still at most once per row).
   - No retry.
   - Never read, log, rethrow or return the error object.
- **File header comment:**
  - llm-call-log prototype, best effort (R6, R7).
  - The hash must never reach a log, error or return value (R18).
  - Keep this file free of `server-only`, db and `next/server` imports.

## Files
- Create: `src/lib/flows/llm-call-log.ts`, `src/lib/flows/llm-call-log.test.ts`

## Steps
1. Write `src/lib/flows/llm-call-log.test.ts` with the cases below and see it fail (module missing).
2. Implement `src/lib/flows/llm-call-log.ts`.
3. `npm run check`, `npx vitest run src/lib/flows/llm-call-log.test.ts`, `npm test`.

## Tests
File `src/lib/flows/llm-call-log.test.ts`.

Setup:
- Spy on every console method (`log`, `info`, `warn`, `error`, `debug`) with `mockImplementation(() => {})`, plus `allLogged()`, as in `interpret.test.ts`.
- Restore real timers in `afterEach`.
- Constants:
  - `S1 = "eeeeeeee-0000-0000-0000-000000000001"`, `H1 = "cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e"`;
  - `S2 = "eeeeeeee-0000-0000-0000-000000000002"`, `H2 = "e4e13751d62c4c004b8bb650139bbd13f9c02675f39c45bdf75966c7c2269155"`;
  - `KEY = "test-key"`, `TEXT = "call me on 07700 900123"`.
- `fakeDeps(write?)` returns `{ deps, tasks: Promise<void>[], events: LogEvent[], schedule: vi.fn, write: vi.fn }`:
  - `schedule = vi.fn((t) => { tasks.push(t()); })` runs the task at once, fire-and-forget, the way `after` would later.
  - `write` defaults to `vi.fn(async () => {})`.
  - `log` pushes to `events`.
- `rec(overrides)` builds a valid `LlmCallRecord` (`outcome "ok"`, `chosenSlugs ["bowling"]`, `latencyMs 100`, `model "gpt-6-luna"`, `request { messages: [...] }`, `response "{}"`).
- Composed runs call the real `matchInterests(text, CATALOGUE, { apiKey: KEY, fetch: stub, record: llmCallRecorder(...), now })`.

Cases:
- **"AT11: switch %j → no recorder, no deps touched"**:
  - `it.each([undefined, "", "off", "ON", "true", "1", " on", "on "])`.
  - `llmCallRecorder(v, S1, deps)` is `undefined`.
  - `schedule`, `write` and `log` were never called.
- **"AT17: switch off end to end → no deps touched, result unchanged"**:
  - Composed ok run (stub `{"ids":["bowling"]}`) with `record: llmCallRecorder("off", S1, deps)`.
  - The result equals the same run without `record` (`[byTitle("Bowling").id]`).
  - `schedule` and `write` were never called.
- **"on: one scheduled write with the row plus hash"**:
  - `llmCallRecorder("on", S1, deps)!(rec())`, then `await Promise.all(tasks)`.
  - `schedule` was called once.
  - `write` was called once with `({ ...rec(), sessionHash: H1 }, expect.any(AbortSignal))`.
  - `events` is `[]`.
- **"AT1 (composed): ok call through matchInterests writes the full row"**:
  - Fake timers. The stub answers after 120 ms with `ok('{"ids":["bowling"]}')`. Use `now: () => Date.now()` and text `"bowling or karaoke"`.
  - Advance 120, then `await Promise.all(tasks)`.
  - Exactly one `write`. Its row has:
    - `model === LLM_MODEL.id`, `outcome "ok"`, `chosenSlugs ["bowling"]`, `latencyMs 120`, `sessionHash H1`;
    - `JSON.stringify(row.request) === String(calls[0].init.body)`;
    - `row.request.messages[1].content === "bowling or karaoke"`;
    - `row.response` equal to the stub's raw body.
- **"AT4: no key with switch on → nothing scheduled"**: a composed run with `apiKey: undefined` gives zero `fetch` calls, zero `schedule`, zero `write`, and the result equals the word-match result.
- **"AT5: row has no raw session id"**: in the AT1 run, `JSON.stringify(row)` does not contain `S1`, and `Object.keys(row).sort()` equals `["chosenSlugs","latencyMs","model","outcome","request","response","sessionHash"]`.
- **"AT23: same session → same hash, other session → different"**:
  - Two composed runs with recorders for `S1` (creator and guest texts `"bowling"` and `"karaoke"`) and one for `S2`.
  - The three rows' `sessionHash` are `[H1, H1, H2]`.
  - No other field differs by session (compare rows with `sessionHash` and `request` removed: `model`, `outcome` and the key sets are equal).
- **"AT6: write rejects → result unchanged, only llm_log_failed logged"**:
  - Real `logEvent` as `deps.log`. `write = vi.fn(async () => { throw new Error("db down"); })`.
  - A composed ok run: the result equals the switch-off result. Then `await Promise.all(tasks)`.
  - `warnSpy` calls equal exactly `[["[preferences] llm_log_failed"]]`, and no other console method was called.
- **"AT7: hanging write → returns at fetch time, dropped after 5 s, no retry"**:
  - Fake timers. The stub answers after 120 ms. `write = vi.fn((_row, signal) => { captured = signal; return new Promise(() => {}); })`.
  - Track `settled`.
  - Advance 120: `settled === true` and `events` is `[]`.
  - Advance `LLM_LOG_WRITE_TIMEOUT_MS - 1`: `events` is `[]`.
  - Advance 1: `events` is `["llm_log_failed"]` and `captured.aborted === true`.
  - Advance 60 000: `write` was still called only once, `events` has length 1, and `await Promise.all(tasks)` resolves.
- **"R7: fast write clears its timer"**: with fake timers and an immediately resolving write, after `await Promise.all(tasks)`, `vi.getTimerCount()` is 0 and `events` is `[]`.
- **"R7: no retry after failure"**: with a rejecting write, after `await Promise.all(tasks)` and advancing 60 000 ms, `write` was called once.
- **"AT8: p95 on vs off within 50 ms"**:
  - Real timers, and a test timeout of `20_000`.
  - The stub answers after a real 5 ms `setTimeout`. The write resolves after 200 ms.
  - Run 50 sequential composed calls **off** (no `record`) and 50 **on** (`llmCallRecorder("on", S1, deps)`), timing each `await matchInterests(...)` with `performance.now()`.
  - `p95 = sorted[Math.ceil(0.95 * 50) - 1]`.
  - Expect `Math.abs(p95On - p95Off) <= 50`.
  - Then `await Promise.all(tasks)`.
- **"AT9/AT27: failing write leaks nothing (%s)"**:
  - `it.each` over three variants, with real `logEvent`:
    - (a) `write` rejects with ``new Error(`new row violates check constraint; Failing row contains (${TEXT}, ${H1})`)``;
    - (b) `write` throws the same error synchronously (not async);
    - (c) `schedule` itself throws an error whose message contains `TEXT` and `H1`.
  - In each composed run with `TEXT`:
    - `await expect(Promise.all(tasks)).resolves.toBeDefined()`, so no task rejects;
    - `events` is `["llm_log_failed"]`;
    - `allLogged()` contains none of `"07700"`, `H1`, `"Failing row"`;
    - `JSON.stringify(result)` contains neither `"07700"` nor `H1`.
- **"AT12: tests run with the switch off"**: `isLlmCallLogOn(process.env.LLM_CALL_LOG)` is `false`. Add a comment: CI and test runs never set it, so no test can write a row through env.
- **"AT12/R9: only src/lib/llm/server.ts reads LLM_CALL_LOG"**:
  - Read every `src/**/*.ts(x)` file that is not `*.test.ts`.
    - Use `readdirSync(srcDir, { recursive: true, encoding: "utf8" })` with `srcDir = new URL("../../", import.meta.url)`, which is `src/`.
    - It returns paths relative to `src/`, with the OS separator. Normalise each to POSIX (`rel.split(path.sep).join("/")`) and prefix `"src/"` before comparing.
  - Collect the files whose text matches `/process\.env\.LLM_CALL_LOG|process\.env\[\s*["']LLM_CALL_LOG/`.
  - Expect every collected path to be in `["src/lib/llm/server.ts"]`, using `expect(found.filter((p) => p !== "src/lib/llm/server.ts")).toEqual([])`. The list is empty until T05 and contains exactly that path after it.
  - Sanity check: the list of scanned files includes `"src/lib/llm/interpret.ts"`, which proves the path format is right.

Typing note for all tests here and in T03/T05: `LlmCallRecord.request` is `Record<string, unknown>`. In tests, read it via a cast such as `(row.request as { messages: { role: string; content: string }[] }).messages[1]` so `npm run check` passes.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/llm-call-log.test.ts` passes; `npm test` passes
- [ ] `src/lib/flows/llm-call-log.ts` imports nothing from `@/lib/db`, `server-only` or `next/server`
- [ ] One commit on the feature branch: `T04: Best-effort recorder flow (llmCallRecorder)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The real DB writer, `after()` and reading `process.env` (T05).
- Changing `handlePicksSubmission` (T05).

## Notes / blocked reason
No deviations. Mutation check: removing `controller.abort()` fails the AT7 test. The composed AT1 test also covers AT5 (one run, one row).
