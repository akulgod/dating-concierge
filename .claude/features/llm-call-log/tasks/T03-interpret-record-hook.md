# T03: Record hook in `interpretFreeText`

Feature: llm-call-log
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02
Covers: AT1 (call level), AT2, AT3, AT4 (call level), AT10, AT21 (call level), R5 (no headers/key in the record)

## Goal
`interpretFreeText` accepts an optional injected `record` callback and `now` clock. For every real OpenAI attempt it calls `record` exactly once, with the exact request, the raw response, the latency, the model, the outcome and (for `ok`) the chosen slugs. It never calls `record` for `no_key`. The outbound request, the return value, the timeout and the `llm_fallback:*` logs are unchanged.

## Context to read first
- `CLAUDE.md` (Stack & architecture: `src/lib/llm/`; Next 16 gotchas: "Never `console.error(err)` in preferences code")
- `.claude/features/llm-call-log/spec.md` (R1–R4, R8, AT1–AT4, AT10, AT21)
- `src/lib/llm/interpret.ts` (the whole file) and `src/lib/llm/interpret.test.ts` (helpers `stub`, `ok`, `choice`, `status`, `hangingStub`, `expectFallback`, `allLogged`)
- `src/lib/core/llm-call-log.ts` (from T02: `LlmCallRecord`, `LlmCallOutcome`)
- `src/lib/core/model-output.ts` (`ModelOutputSchema` does not filter or dedupe, so `checked.data.ids` is "as returned")

## Design (copied from plan.md)
```ts
export type InterpretOptions = {
  apiKey: string | undefined;
  fetch: typeof fetch;
  timeoutMs?: number;
  record?: (call: LlmCallRecord) => void; // llm-call-log; called once per real attempt, never for no_key
  now?: () => number;                     // ms clock for latency; default () => performance.now()
};
```
Structure (pinned, so no return path is missed or recorded twice):
- **A new private `attempt(body: string, opts)`.** It returns `{ result: AttemptResult; response: string | null; latencyMs: number }`, where `AttemptResult = { ok: true; slugs: string[] } | { ok: false; reason: Exclude<LlmFailure, "no_key"> }`.
  - It holds **all** of today's logic from `new AbortController()` through `finally { clearTimeout(timer) }`: timeout, fetch, status mapping, parsing, and the outer `catch` → `invalid_response`.
  - It sends `body` unchanged as the fetch `body`. The headers are unchanged.
  - It keeps `let raw: string | null = null` and sets it as soon as `await res.text()` returns.
  - It never throws.
- **Latency:**
  - `const now = opts.now ?? (() => performance.now())`.
  - `start = now()` immediately before `opts.fetch(...)`.
  - `stop = now()` immediately after `res.text()` resolves, or first thing in the fetch/text `catch` (timeout, network).
  - If the outer catch fires before `stop` was set, use `now()` there.
  - `latencyMs = Math.max(0, Math.round(stop - start))`. Parsing time is not included.
- **`interpretFreeText(text, catalogue, opts)`:**
  1. `if (!opts.apiKey) return { ok: false, reason: "no_key" };` with no record.
  2. `const request = buildInterpretRequest(text, catalogue); const body = JSON.stringify(request);`. This is built once and stringified once, which keeps the body byte-identical with or without a recorder (R8).
  3. `const a = await attempt(body, opts);`
  4. If `opts.record` is set, call it once inside `try { … } catch { logEvent("llm_log_failed"); }` with `{ request, response: a.response, latencyMs: a.latencyMs, model: LLM_MODEL.id, outcome: a.result.ok ? "ok" : a.result.reason, chosenSlugs: a.result.ok ? [...a.result.slugs] : null }`.
  5. `return a.result;`
- **What the record never holds:** headers, the API key or anything not listed above.
- **Leave alone:** `matchInterests`, `buildInterpretRequest`, `LLM_MODEL`, `LLM_TIMEOUT_MS` and the status mapping are unchanged. `matchInterests` keeps logging `llm_fallback:${result.reason}`. That's the same `reason` that was recorded, which is the R2 "same outcome" guarantee.
- **Update the doc comment** on `interpretFreeText`: "One attempt, never throws. Never logs or returns text or response bodies. An injected `record` (llm-call-log) receives the request and raw response once per real attempt; it is never called for no_key."

## Files
- Modify: `src/lib/llm/interpret.ts`, `src/lib/llm/interpret.test.ts`

## Steps
1. Add the tests below to `interpret.test.ts` (a new `describe("llm-call-log record", …)`) and the comment to the existing AT21 block. Run `npx vitest run src/lib/llm/interpret.test.ts` and see the new tests fail.
2. Refactor `interpret.ts` as designed. All existing tests in the file must stay green without edits, apart from the added comment.
3. `npm run check`, `npm test`.

## Tests
File `src/lib/llm/interpret.test.ts`.

Setup:
- Add a helper `recorder()` that returns `{ record: vi.fn<(c: LlmCallRecord) => void>(), get one() { /* asserts exactly 1 call, returns its arg */ } }`.
- Add a helper `delayed(ms, make)`: `(call) => new Promise<Response>((r) => setTimeout(() => r(make()), ms))`.
- Use `vi.useFakeTimers()` plus `now: () => Date.now()` wherever latency is asserted. The existing `afterEach` restores real timers.
- `LlmCallRecord.request` is `Record<string, unknown>`. Read it in tests via a cast such as `(rec.request as { messages: { role: string; content: string }[] }).messages[1]` so `npm run check` passes.

Existing block `describe("AT21: never logged")`: add a comment above it:
`// Server logs only. The database part of preferences R8 is superseded when LLM_CALL_LOG is on (llm-call-log spec D7): the text may then be stored in llm_calls, never logged.`
Don't change its assertions.

New cases:
- **"llm-call-log AT1: ok call records one full row"**:
  - Setup: fake timers. `stub(delayed(120, () => ok('{"ids":["bowling"]}')))`. Call `matchInterests("bowling or karaoke", catalogue, { apiKey: KEY, fetch, record, now: () => Date.now() })`, then `await vi.advanceTimersByTimeAsync(120)`.
  - The result equals `bowling`.
  - `record` was called exactly once with:
    - `model: LLM_MODEL.id`;
    - `outcome: "ok"`;
    - `chosenSlugs: ["bowling"]`;
    - `latencyMs: 120`;
    - `response`: exactly the raw body string the stub returned (`JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: '{"ids":["bowling"]}', refusal: null } }] })`).
  - `JSON.stringify(rec.request) === String(calls[0].init.body)`.
  - `rec.request.messages[1]` equals `{ role: "user", content: "bowling or karaoke" }`.
  - `rec.request.messages[0].content` contains `"bowling | Bowling | "`, i.e. the catalogue prompt.
- **"llm-call-log R3: chosen slugs are stored as returned"**:
  - Setup: stub `ok('{"ids":["bowling","not-a-real-id","bowling"]}')`.
  - `chosenSlugs` equals `["bowling","not-a-real-id","bowling"]`.
  - The return value still equals `bowling`, filtered by `resolveModelIds`.
- **"llm-call-log AT2: %s"**:
  - `it.each` over `[name, responder, reason]`:

    | name | responder | reason |
    |---|---|---|
    | network | fetch throws `TypeError("fetch failed")` | `network` |
    | 429 rate limit | `status(429, quotaBody("rate_limit_exceeded","requests"))` | `rate_limit` |
    | 429 quota | `status(429, quotaBody("insufficient_quota","insufficient_quota"))` | `quota` |
    | 401 | `status(401)` | `auth` |
    | 403 | `status(403)` | `auth` |
    | 500 | `status(500)` | `server_error` |
    | 503 | `status(503)` | `server_error` |
    | 400 | `status(400)` | `http_error` |
    | non-JSON | `new Response("<html>", { status: 200 })` | `invalid_response` |
    | refusal | `choice("stop", null, "I can't help with that")` | `refusal` |
    | cut off | `choice("length", '{"ids":["bowl')` | `truncated` |
    | empty | `ok("")` | `empty` |

    Define a local `quotaBody` or reuse the existing one by moving it to module scope.
  - For each:
    - `record` was called exactly once, with `outcome === reason` and `chosenSlugs === null`;
    - `warnSpy` was called with `` `[preferences] llm_fallback:${reason}` ``;
    - the return value equals `bowling`, the word-match fallback for `"Bowling!!"`.
- **"llm-call-log: raw error body is kept; no body → null"**:
  - `status(500, "oops")` → `response === "oops"`.
  - Network (fetch throws) → `response === null`.
- **"llm-call-log AT3: timeout row"**:
  - Setup: fake timers, `hangingStub()`, `now: () => Date.now()`, then `advanceTimersByTimeAsync(3000)`.
  - The record has `outcome "timeout"`, `response null`, `chosenSlugs null`, and `latencyMs` ≥ 3000 and ≤ 3200.
  - The result is still `bowling` and the promise settled at 3000, not 2999. Reuse the AT43 settle pattern.
- **"llm-call-log AT4: no key (%j) → no record"**:
  - `it.each([undefined, ""])`.
  - `record` is not called and `calls` has length 0.
  - The result equals `bowling`, and `expectFallback("no_key")`.
- **"llm-call-log AT10: body byte-identical with and without recorder"**:
  - Run the same text (`"pottery"`) and catalogue twice: once without `record`, once with.
  - `String(callsA[0].init.body) === String(callsB[0].init.body)`.
  - `JSON.parse(body).store === false`.
  - The `init.headers` are equal, and both return values are equal.
- **"llm-call-log AT10: timeout and fallback unchanged with recorder"**:
  - Fake timers, `hangingStub`, with `record`.
  - It's not settled at 2999 and settles at 3000 with `bowling`.
  - `calls` has length 1, so there's no retry.
- **"llm-call-log R5: record holds no key, headers or extra fields"**:
  - After an ok call, `Object.keys(rec).sort()` equals `["chosenSlugs","latencyMs","model","outcome","request","response"]`.
  - `JSON.stringify(rec)` contains neither `"test-key"` nor `"Bearer"` nor `"Authorization"`.
- **"llm-call-log: a throwing recorder never changes the result"**:
  - `record = () => { throw new Error("boom call me on 07700 900123"); }` with an ok stub.
  - The return value equals the same call without a recorder.
  - The only console output is `warn("[preferences] llm_log_failed")`, so `allLogged()` doesn't contain `"07700"` or `"boom"`.
- **"llm-call-log AT21: text reaches the record only"**:
  - `TEXT = "call me on 07700 900123"`, with an ok stub and a stub echoing the text in a 400 body (`status(400, JSON.stringify({ error: { message: TEXT } }))`).
  - `rec.request.messages[1].content === TEXT`.
  - `allLogged()` doesn't contain `"07700"`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/llm/interpret.test.ts` passes (all old and new tests); `npm test` passes
- [ ] `git diff src/lib/llm/interpret.test.ts` shows no deleted or weakened existing assertion
- [ ] One commit on the feature branch: `T03: Record hook in interpretFreeText`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Hashing, the switch, scheduling or any DB write (T04, T05).
- Changing `matchInterests`'s signature, the prompt, the schema, the model or the status mapping.
- `server.ts` (T05).

## Notes / blocked reason
