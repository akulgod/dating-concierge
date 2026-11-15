# T02: Core: outcomes, record types, switch, session hash, `llm_log_failed`

Feature: llm-call-log
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT11 (switch rule), AT24 (code side), AT2 (outcome list)

## Goal
The pure building blocks exist in `src/lib/core/llm-call-log.ts`:
- the outcome list and type;
- the `LlmCallRecord` / `LlmCallRow` types;
- `isLlmCallLogOn`;
- `sessionIdHash`.

`LogEvent` also gains `"llm_log_failed"`. Nothing calls them yet.

## Context to read first
- `CLAUDE.md` (Stack & architecture: `src/lib/core/`; Next 16 gotchas: "Never `console.error(err)` in preferences code")
- `.claude/features/llm-call-log/spec.md` (R2, R9, R16, AT11, AT24)
- `src/lib/core/token.ts` (`hashToken`: the `node:crypto` pattern to copy) and `src/lib/core/token.test.ts`
- `src/lib/core/log-event.ts`

## Design (copied from plan.md)
```ts
// src/lib/core/llm-call-log.ts
import { createHash } from "node:crypto";
import type { LlmFailure } from "./log-event";

/** Spec R2 plus "ok". Must equal the DB check list in the llm_calls migration. */
export const LLM_CALL_OUTCOMES = ["ok", "timeout", "network", "rate_limit", "quota", "auth",
  "server_error", "http_error", "invalid_response", "refusal", "truncated", "empty"] as const;
export type LlmCallOutcome = (typeof LLM_CALL_OUTCOMES)[number];

/** What interpretFreeText hands to an injected recorder, once per real attempt. */
export type LlmCallRecord = {
  request: Record<string, unknown>; // the object whose JSON.stringify was the body sent; never headers
  response: string | null;          // raw body text; null when none was received
  latencyMs: number;                // whole ms, >= 0
  model: string;                    // LLM_MODEL.id
  outcome: LlmCallOutcome;
  chosenSlugs: string[] | null;     // ok only, as returned by the model (before resolveModelIds)
};
export type LlmCallRow = LlmCallRecord & { sessionHash: string };

/** R9: logging is on only for the exact string "on". */
export function isLlmCallLogOn(value: string | undefined): boolean;   // value === "on"

/** R16: lowercase hex SHA-256 of the session id's canonical text (lowercased), UTF-8. */
export function sessionIdHash(sessionId: string): string;
// createHash("sha256").update(sessionId.toLowerCase(), "utf8").digest("hex")
```
- Add a compile-time guard in the same file so the outcome list can't drift from `LlmFailure`. For example, two type-level checks that fail `tsc` if `LlmCallOutcome` is not exactly `"ok" | Exclude<LlmFailure, "no_key">` (both directions of `extends`). Write it as unexported types or `const _check: … = true` lines. Lint must stay green, so use the `_`-prefix or a `// eslint-disable-next-line` only if the config needs it.
- File header comment:
  - llm-call-log prototype, spec R2/R9/R16.
  - The hash is the only identifier allowed in a row, and it must never be logged or sent to a client (R18).
- `src/lib/core/log-event.ts`:
  - Add `| "llm_log_failed"` to `LogEvent`.
  - Change the header comment to: `// The only logger for the preferences feature. Never log error objects, response bodies, prompts, user text (preferences R8) or the llm-call-log session hash (llm-call-log R7, R18).`
  - `logEvent` itself is unchanged, so the output is `[preferences] llm_log_failed`.

## Files
- Create: `src/lib/core/llm-call-log.ts`, `src/lib/core/llm-call-log.test.ts`
- Modify: `src/lib/core/log-event.ts`

## Steps
1. Write `src/lib/core/llm-call-log.test.ts` with the cases below and see it fail (module missing).
2. Implement `src/lib/core/llm-call-log.ts` and the `log-event.ts` change.
3. `npm run check`, `npx vitest run src/lib/core/llm-call-log.test.ts`, `npm test`.

## Tests
File `src/lib/core/llm-call-log.test.ts`.
- "AT24: known vectors":
  - `sessionIdHash("eeeeeeee-0000-0000-0000-000000000001")` → `"cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e"`;
  - `sessionIdHash("eeeeeeee-0000-0000-0000-000000000002")` → `"e4e13751d62c4c004b8bb650139bbd13f9c02675f39c45bdf75966c7c2269155"`.
  - The same literals are asserted against the SQL expression in T01's pgTAP test.
- "AT24: 64 lowercase hex chars": for both vectors, the result matches `/^[0-9a-f]{64}$/`.
- "R16: canonical form: uppercase input hashes like lowercase": `sessionIdHash("EEEEEEEE-0000-0000-0000-000000000001")` equals vector 1.
- "R16: different sessions → different hashes": vector 1 ≠ vector 2.
- "R16: never returns the input": the result does not contain `"eeeeeeee"`.
- "AT11: on only for exactly 'on'": `isLlmCallLogOn("on")` → `true`.
- "AT11: off for %j": `it.each([undefined, "", "off", "ON", "On", "true", "1", "yes", " on", "on ", "on\n"])` → `false`.
- "R2: outcome list is exactly the spec's": `LLM_CALL_OUTCOMES` deep-equals `["ok","timeout","network","rate_limit","quota","auth","server_error","http_error","invalid_response","refusal","truncated","empty"]` and does not contain `"no_key"`.
- (Type-level, checked by `npm run check`) the compile-time guard above.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/llm-call-log.test.ts` passes; `npm test` passes
- [ ] One commit on the feature branch: `T02: Core outcomes, record types, switch, session hash, llm_log_failed`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Calling any of this from `interpret.ts` (T03) or the flow (T04).
- Reading `process.env` anywhere. `isLlmCallLogOn` takes the value as a parameter. Only `src/lib/llm/server.ts` reads the env var (T05).

## Notes / blocked reason
