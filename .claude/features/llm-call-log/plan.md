# LLM call log: implementation plan

Spec: ./spec.md (must be `Status: approved`)
Status: building <!-- draft → approved (user only) → building → done -->

## Base
Branch `feat/llm-call-log`, built on `main` at `6fac8a5` (preferences, design-system and live-match merged). Everything this plan hooks into exists:
- `interpretFreeText`, `matchInterests`, `buildInterpretRequest` and `LLM_MODEL` in `src/lib/llm/interpret.ts`.
- `matchInterestsWithEnv` in `src/lib/llm/server.ts`.
- `handlePicksSubmission` and `SubmitPicksDeps` in `src/lib/flows/submit-picks.ts`.
- `picksDeps` in `src/app/s/[code]/actions.ts`.
- `logEvent`, `LogEvent` and `LlmFailure` in `src/lib/core/log-event.ts`.
- `hashToken` (`node:crypto` pattern) in `src/lib/core/token.ts`.
- `scripts/db-cleanup.mjs` and `.github/workflows/cleanup.yml`.

**Process note:** `CLAUDE.md` has an uncommitted user edit ("Ask questions one at a time…"). Commit it on its own (e.g. `docs: ask questions one at a time`) before T01, so it doesn't land inside a `T##` commit.

## Resolved spec items
1. **Best-effort write mechanism: `after()` from `next/server`.**
   - `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md` says:
     - `after` works in Server Functions.
     - It runs "even if the response didn't complete successfully. Including when … `redirect` is called". `submitPicks` always ends in `redirect()`.
     - On Vercel it maps to `waitUntil`, which keeps the invocation alive until the task settles, up to the route's max duration.
   - The alternatives are worse:
     - A bare un-awaited promise can be frozen or cut off when the response ends.
     - `@vercel/functions` `waitUntil` is a new dependency, which breaks R14.
     - Awaiting the write with a ≤ 50 ms cap would drop most writes and still add latency.
   - `after` throws outside a request scope, and Vitest has none. So only `src/lib/llm/server.ts` imports it, and the flow gets it injected as `schedule`.
   - **A dropped write** (DB error, timeout, platform kill) loses that row. That's acceptable (R7). No retry and no queue. One `llm_log_failed` event is logged when the code sees the failure. A platform kill logs nothing.
2. **`sessions.code` exists.** It's `code text not null unique` in `supabase/migrations/20261112085556_core_loop_schema.sql`. The lookup `select id from sessions where code = '<code>';` is correct as written. Codes are case-sensitive.
3. **"Swipe again" creates a new session id (AT23).**
   - `src/app/s/[code]/views/results.tsx` line 52 renders `<StartButton label="Swipe again" />` from `src/app/start-button.tsx`.
   - That calls `createSession` (`src/app/actions.ts`) → `insertSession` (`src/lib/db/create-session.ts`). This inserts a new `sessions` row with a fresh `gen_random_uuid()` id and a new code.
   - Both people then submit picks again in the new session, so its rows get a **new** hash. Nothing links the two hashes.
4. **The `messages -> 1` path is correct.**
   - `buildInterpretRequest` returns `messages: [{ role: "developer", content: prompt }, { role: "user", content: text }]`.
   - Postgres `jsonb -> int` is zero-based, so `request -> 'messages' -> 1 ->> 'content'` is the participant's trimmed text.
   - The review query stays as the spec wrote it.

## Design summary
- **Table:** one new table, `llm_calls`, with deny-all RLS. It comes with a SQL purge function, `purge_old_llm_calls()`, that the existing daily `db:cleanup` calls, plus a pgTAP test.
- **Recording in `interpretFreeText`:**
  - It gains an optional injected, synchronous `record` callback (same pattern as `fetch`).
  - The callback is called **exactly once per real attempt**, never for `no_key`, from a single point after the attempt finishes.
  - It receives a plain `LlmCallRecord`:
    - the exact request object whose `JSON.stringify` was sent;
    - the raw response body, or `null`;
    - whole-ms latency;
    - the model id;
    - the same outcome the fallback logs;
    - for `ok`, the slugs as the model returned them.
  - The request is built and stringified once, so the outbound body is byte-identical with logging on or off.
- **`llmCallRecorder` (new flow in `src/lib/flows/llm-call-log.ts`):**
  - It turns the switch value and the session id into either `undefined` (switch not exactly `on`: nothing computed, no deps touched) or a recorder.
  - The recorder adds `sessionIdHash(sessionId)` and hands a never-rejecting write task to `schedule`.
  - The task races the DB insert against a 5 s timeout (aborting the insert on timeout) and logs only `llm_log_failed` on failure.
- **Wiring:**
  - `handlePicksSubmission` now passes the session id to `deps.matchInterests(text, sessionId)`.
  - `actions.ts` forwards it to `matchInterestsWithEnv(text, catalogue, sessionId)`.
  - `server.ts`, the only reader of `LLM_CALL_LOG`, builds the recorder with `schedule = after`, `write = insertLlmCall` and `log = logEvent`.
- No UI, no new dependency, one new env var.

## Data model
New migration `npx supabase migration new llm_calls` (T01). The DDL is pinned:

```sql
-- llm-call-log (.claude/features/llm-call-log/spec.md). PROTOTYPE: stores the
-- preferences free text and OpenAI's raw response for 30 days when
-- LLM_CALL_LOG=on. Knowingly overrides principles 1 and 5 and preferences R8
-- for these rows only. Remove with the feature (see plan.md "Removal").
-- No foreign keys on purpose: rows must outlive their session (R11).
create table public.llm_calls (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  model text not null check (char_length(model) between 1 and 100),
  outcome text not null check (outcome in ('ok', 'timeout', 'network', 'rate_limit', 'quota', 'auth',
    'server_error', 'http_error', 'invalid_response', 'refusal', 'truncated', 'empty')),
  latency_ms integer not null check (latency_ms >= 0),
  -- SHA-256 hex of the session id's canonical text (R16). Never the id, code or a participant.
  session_hash text not null check (session_hash ~ '^[0-9a-f]{64}$'),
  request jsonb not null,           -- the request body as sent (holds the free text)
  response text,                    -- raw body as received; null = no response (timeout, network)
  chosen_slugs text[],              -- ok rows only, as the model returned them
  check ((outcome = 'ok') = (chosen_slugs is not null))
);
create index llm_calls_created_at_idx on public.llm_calls (created_at);
create index llm_calls_session_hash_idx on public.llm_calls (session_hash);
alter table public.llm_calls enable row level security;
revoke all on public.llm_calls from anon, authenticated;

-- 30-day retention (R11), called by scripts/db-cleanup.mjs. Returns rows deleted.
create function public.purge_old_llm_calls() returns integer
  language sql volatile security invoker set search_path = ''
  as $$
    with deleted as (
      delete from public.llm_calls
      where created_at < pg_catalog.now() - interval '30 days'
      returning 1
    )
    select count(*)::integer from deleted
  $$;
revoke execute on function public.purge_old_llm_calls() from public, anon, authenticated;
grant execute on function public.purge_old_llm_calls() to service_role;
```
- `outcome` values are exactly spec R2 plus `ok`. `no_key` is rejected.
- `request` is `jsonb`. Postgres normalises key order and whitespace, but every value, including the free text, is stored exactly. Decision D3.
- `src/lib/database.types.ts` is regenerated with `npm run db:types`.

## Access control
| Resource | anonymous / Visitor | Creator / Guest (any session) | Owner (Supabase dashboard / secret key) | enforced by |
|---|---|---|---|---|
| `llm_calls` select/insert/update/delete | denied | denied; never returned by any page, action or analytics | full | RLS on, zero policies, `revoke all … from anon, authenticated`; only `src/lib/db/llm-calls.ts` (`server-only`, secret key) touches it, insert only |
| `purge_old_llm_calls()` | denied | denied | execute (service_role) | `revoke execute … from public, anon, authenticated`; `grant execute … to service_role` |
| Session hash | never | never (not in any return value, log line, thrown error or analytics event) | in the table only | `llmCallRecorder` only passes it to `deps.write`; the task swallows all errors and logs only the fixed `llm_log_failed` |

The app code only ever **inserts** into `llm_calls`. No app code reads it. The owner reads it in the SQL editor.

## Server logic

### Core: `src/lib/core/llm-call-log.ts` (T02)
```ts
import { createHash } from "node:crypto";
import type { LlmFailure } from "./log-event";

/** Spec R2 plus "ok". Must equal the DB check list in the llm_calls migration. */
export const LLM_CALL_OUTCOMES = ["ok", "timeout", "network", "rate_limit", "quota", "auth",
  "server_error", "http_error", "invalid_response", "refusal", "truncated", "empty"] as const;
export type LlmCallOutcome = (typeof LLM_CALL_OUTCOMES)[number];
// Compile-time guard (implementer writes it): LlmCallOutcome must be exactly "ok" | Exclude<LlmFailure, "no_key">.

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
export function isLlmCallLogOn(value: string | undefined): boolean; // value === "on"

/** R16: lowercase hex SHA-256 of the session id's canonical text (lowercased), UTF-8. */
export function sessionIdHash(sessionId: string): string;
// createHash("sha256").update(sessionId.toLowerCase(), "utf8").digest("hex")
```
`src/lib/core/log-event.ts`:
- Add `"llm_log_failed"` to `LogEvent`.
- Extend the header comment to "…(preferences spec R8; llm-call-log R7, R18: never the session hash either)".

Test vectors, shared by Vitest (T02) and pgTAP (T01):
| session id | `sessionIdHash` / `encode(sha256(convert_to(id::text,'UTF8')),'hex')` |
|---|---|
| `eeeeeeee-0000-0000-0000-000000000001` | `cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e` |
| `eeeeeeee-0000-0000-0000-000000000002` | `e4e13751d62c4c004b8bb650139bbd13f9c02675f39c45bdf75966c7c2269155` |

### Recorder hook: `src/lib/llm/interpret.ts` (T03)
```ts
export type InterpretOptions = {
  apiKey: string | undefined;
  fetch: typeof fetch;
  timeoutMs?: number;
  record?: (call: LlmCallRecord) => void; // llm-call-log; called once per real attempt, never for no_key
  now?: () => number;                     // ms clock for latency; default () => performance.now()
};
```
Structure (pinned, so no return path is missed or double-recorded):
- **A new private `attempt(body: string, opts)`.** It returns `{ result: AttemptResult; response: string | null; latencyMs: number }`, where `AttemptResult = { ok: true; slugs: string[] } | { ok: false; reason: Exclude<LlmFailure, "no_key"> }`.
  - It holds **all** of today's logic from `new AbortController()` through the `finally { clearTimeout }`: timeout, fetch, status mapping, parsing, and the outer catch → `invalid_response`.
  - It sends `body` as is.
  - It keeps `let raw: string | null = null` and sets it as soon as `await res.text()` returns.
  - It never throws.
- **Latency:**
  - `start = now()` immediately before `opts.fetch(...)`.
  - `stop = now()` immediately after `res.text()` resolves, or in the fetch/text `catch` (timeout or network).
  - `latencyMs = Math.max(0, Math.round(stop - start))`.
  - Parsing time is not included.
  - If the outer catch fires before `stop` was taken, use `now()` at that point.
- **`interpretFreeText(text, catalogue, opts)`:**
  1. `if (!opts.apiKey) return { ok: false, reason: "no_key" }`, with no record.
  2. `const request = buildInterpretRequest(text, catalogue); const body = JSON.stringify(request);`
  3. `const a = await attempt(body, opts);`
  4. If `opts.record` is set, call it **once** inside `try { … } catch { logEvent("llm_log_failed") }` with `{ request, response: a.response, latencyMs: a.latencyMs, model: LLM_MODEL.id, outcome: a.result.ok ? "ok" : a.result.reason, chosenSlugs: a.result.ok ? [...a.result.slugs] : null }`.
  5. `return a.result`.
- **What the record never holds:** the record never contains headers or the API key.
- **`matchInterests` stays as it is.** Its `llm_fallback:<reason>` log uses the same `result.reason` that was recorded (R2).
- **`ModelOutputSchema`** (`z.strictObject({ ids: z.array(z.string()) })`) does not filter or dedupe. So `checked.data.ids` is "the slugs as returned" (R3). `resolveModelIds` still does the filtering for the return value.

### Best-effort recorder: `src/lib/flows/llm-call-log.ts` (T04)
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
2. `const sessionHash = sessionIdHash(sessionId)`, computed once per recorder.
3. **The recorder** `(call) => { try { deps.schedule(() => writeOnce({ ...call, sessionHash })) } catch { deps.log("llm_log_failed") } }`. It never throws and never awaits.
4. **`writeOnce(row)`** (private) **never rejects**. Next logs rejected `after()` callbacks, and a Postgres check-constraint error's detail quotes the whole failing row, including the text and the hash.
   - Make an `AbortController`.
   - Start a `setTimeout(LLM_LOG_WRITE_TIMEOUT_MS)`.
   - `await Promise.race([deps.write(row, signal).then(() => "ok", () => "failed"), timeoutPromise /* "timeout" */])`.
     - Invoke `deps.write` inside a `try` so a synchronous throw counts as `"failed"`.
     - Attach the `.then(ok, fail)` handlers so a late rejection is never unhandled.
   - `clearTimeout` as soon as the race settles.
   - On `"timeout"`, call `controller.abort()`.
   - On `"failed"` or `"timeout"`, call `deps.log("llm_log_failed")` exactly once.
   - Wrap the whole body in `try/catch`; the catch also logs `llm_log_failed`.
   - No retry.
   - The error object is never read, logged, rethrown or returned.

### DB writer: `src/lib/db/llm-calls.ts` (T05)
```ts
import "server-only";
/** Insert one llm_calls row. Never logs. Throws only a fixed Error("llm_calls insert failed") — never the PostgrestError (its details quote the row). */
export async function insertLlmCall(row: LlmCallRow, signal: AbortSignal): Promise<void>;
// db().from("llm_calls").insert({ model: row.model, outcome: row.outcome, latency_ms: row.latencyMs,
//   session_hash: row.sessionHash, request: row.request as Json, response: row.response,
//   chosen_slugs: row.chosenSlugs }).abortSignal(signal)
// Also catch a thrown abort/network error and rethrow the same fixed Error.
```

### Wiring (T05)
- **`src/lib/flows/submit-picks.ts`:**
  - `SubmitPicksDeps.matchInterests(text: string, sessionId: string): Promise<string[]>`.
  - The flow calls `deps.matchInterests(text, sessionId)`, with the `sessionId` returned by `loadView`.
  - Nothing else changes, and the flow stays free of db, `server-only` and `next/server` imports.
- **`src/app/s/[code]/actions.ts`:** `matchInterests: async (text, sessionId) => matchInterestsWithEnv(text, await listActiveCatalogue(), sessionId)`. A one-argument lambda would still typecheck and silently drop the id, so this edit is mandatory.
- **`src/lib/llm/server.ts`:**
```ts
import "server-only";
import { after } from "next/server";
export function matchInterestsWithEnv(text: string, catalogue: readonly LlmCatalogueEntry[], sessionId: string): Promise<string[]> {
  return matchInterests(text, catalogue, {
    apiKey: process.env.OPENAI_API_KEY,
    fetch: globalThis.fetch,
    record: llmCallRecorder(process.env.LLM_CALL_LOG, sessionId, {
      schedule: (task) => after(task), write: insertLlmCall, log: logEvent,
    }),
  });
}
```
`server.ts` is the **only** file that reads `process.env.LLM_CALL_LOG`, and a scan test (T04) enforces it.

### Cleanup job (T06)
`scripts/db-cleanup.mjs`:
1. Keep today's expired-session delete first.
2. **Always** run `db.rpc("purge_old_llm_calls")` afterwards, even if step 1 failed.
3. Print `Deleted <n> expired session(s).` and `Deleted <n> LLM call log row(s) older than 30 days.`
4. On an error, print `Cleanup failed: <message>` or `LLM call log purge failed: <message>`. Postgres messages for a delete/rpc never quote rows.
5. `process.exit(1)` if **either** step failed.

Running both steps independently means a missing function (merged before `db push`, or after removal) never stops session retention. The comment in `.github/workflows/cleanup.yml` gains the 30-day rule. There's no new workflow or schedule.

## Integrations
OpenAI: no change.
- Same model, prompt, schema, `store: false`, 3 s abort and no retry.
- The outbound body is byte-identical with logging on or off: it's built once, stringified once, and the recorder only gets the object afterwards.
- No new data is sent to OpenAI.
- Supabase receives the new rows (request with free text, raw response, outcome, latency, model, session hash).

## UI
None. No copy changes (D5); `picks-copy.test.ts` is untouched.

## Privacy enforcement
- **P1 / preferences R8 (overridden for the DB only, while on):**
  - Text lands only in `llm_calls.request` (and possibly `response`, if OpenAI echoes it).
  - Server logs stay fixed-name only: `llm_log_failed` is a `LogEvent` literal, and the write task never touches the error object.
  - Tests: T03 and T04 scan every console method for the text; T05 scans the flow events and the action return value.
- **R5, no identifiers:**
  - The table has no column for the session id, code, participant, chips, IP or user agent (pgTAP `columns_are`).
  - The record is built from the request object and response text only, with no headers or key (T03 test).
  - The flow passes only the session id, which is hashed before scheduling (T04/T05 tests assert the raw id, code and participant id never appear in the row).
- **R18, hash never leaks:** it exists only in the recorder closure and the row passed to `deps.write`. Tests in T04 and T05 cover the console output, `LogEvent`s, the `matchInterests` return value, the `handlePicksSubmission` return value and settled task values. There are no analytics changes.
- **P2/P3:** no swipe data; writes happen at picks time; nothing is shown in the app.
- **P4:** the hash is not the code and isn't reversible (spec A8).
- **P5 (overridden for these rows):** 30-day purge via `purge_old_llm_calls()` in the daily job, plus the owner's manual wipe and per-session delete (*Owner SQL*).
- **P6:** RLS on, zero policies, revoked grants; insert only from `server-only` code with the secret key.
- **P7:** no new analytics events or props.
- **R9, switch:**
  - `isLlmCallLogOn` is exact-match.
  - When it's off, `llmCallRecorder` returns `undefined` before computing anything, so `interpretFreeText` never calls a recorder, and `schedule` and `write` are never reached.
  - Tests pass the switch value as an argument. No test sets `process.env.LLM_CALL_LOG` (AT12).

## Owner SQL (documented statements; save in the Supabase SQL editor)
Review the newest rows (D6, R15, AT20). The query is the spec's own, with the path checked:
```sql
select
  created_at,
  left(session_hash, 8)                        as session,
  outcome,
  latency_ms,
  request -> 'messages' -> 1 ->> 'content'     as free_text,
  chosen_slugs
from llm_calls
order by created_at desc
limit 50;
```
Find a session id from a link code (AT26; works only while the session exists):
```sql
select id from sessions where code = '<code>';
```
Find one session's rows, given its id (R17):
```sql
select created_at, outcome, latency_ms, request -> 'messages' -> 1 ->> 'content' as free_text, chosen_slugs
from llm_calls
where session_hash = encode(sha256(convert_to('<session-uuid>', 'UTF8')), 'hex')
order by created_at;
```
Delete one session's rows, given its id (R17, AT25):
```sql
delete from llm_calls
where session_hash = encode(sha256(convert_to('<session-uuid>', 'UTF8')), 'hex');
```
Delete all rows (R12, AT16):
```sql
delete from llm_calls;
```
`<session-uuid>` must be the lowercase hyphenated form, which is what `select id` prints.

### Removal (R12)
1. Unset `LLM_CALL_LOG` in Vercel Production and redeploy (or just unset it; the next deploy picks it up). Logging stops with no code change.
2. Later, a removal PR:
   - a migration with `drop function public.purge_old_llm_calls(); drop table public.llm_calls;`;
   - remove the purge step from `scripts/db-cleanup.mjs`;
   - remove `record`/`now` wiring, `llmCallRecorder`, `insertLlmCall`, `src/lib/core/llm-call-log.ts`;
   - revert the CLAUDE.md exceptions;
   - `npm run db:types`.
   - Deploy order: merge code first, then `npx supabase db push`. The cleanup script tolerates a missing function, but exits 1 until both land.

## Ops & config
- **New env var `LLM_CALL_LOG`** (approved in the spec, R14): server-only, and only the exact value `on` enables logging.
  - Add it to `.env.example`, empty (T07).
  - Never in `ci.yml`, claude.ai/code env vars or `NEXT_PUBLIC_*`. Off in Preview, which shares the hosted DB.
  - Set to `on` in Vercel **Production** only while reviewing.
- **Schema deploy:** `npx supabase db push` against the hosted project **before merging**, because the daily workflow from `main` calls `purge_old_llm_calls()`, and before setting `LLM_CALL_LOG=on` in Vercel.
- No new dependency, hosted service, workflow or schedule. `.github/workflows/cleanup.yml` changes its comment only.
- `scripts/cloud-setup.sh` and `scripts/cloud-session-start.sh` are unchanged. The placeholder `.env.local` leaves the switch unset.

## Decisions & risks
- **D1 `after()` for the write**, injected as `schedule`. See *Resolved spec items* 1.
- **D2 The record callback is synchronous and the hash is added outside `interpret.ts`.**
  - `interpret.ts` never knows the session. The submit flow already has the session id and passes it down, and the recorder hashes it.
  - This keeps `interpret.ts` free of identifiers and its request untouched (R5, R8).
- **D3 `request` is `jsonb`, not text.** It makes the review query a plain path. Key order and whitespace are normalised, but all values, including the text, are exact. Tests compare `JSON.stringify(record.request)` to the body actually sent.
- **D4 A SQL purge function, not a supabase-js delete in the script.** The 30-day rule then lives in SQL and is pgTAP-tested at the 29d23h / 30d1h boundary (AT15). The script can't be unit-tested.
- **D5 A 5 s write timeout with an abort.** Without one, a hung insert would hold the Vercel invocation open until max duration. 5 s is far above a normal insert (tens of ms). Question 3.
- **D6 Plain SHA-256, no pepper** (spec A8 and open question 1, still marked open in the spec). The plan builds option (a). Question 1.
- **D7 The full request, including the ~25-line catalogue prompt, goes in every row** (spec A6 default; roughly 3–5 KB per row). Question 2.
- **D8 No FK to `sessions`.** Rows follow the 30-day rule, not session deletion (R11).
- **D9 Swipe again = new session = new hash.** See *Resolved spec items* 3.
- **Risk: Preview shares the hosted DB.** Turning the switch on there writes real rows. Mitigation: documented in CLAUDE.md and `.env.example`.
- **Risk: a merge before `db push`.** The daily purge step fails and the job goes red, but sessions are still deleted (T06 runs both steps).
- **Risk: a row lost to a platform kill** after the response. Acceptable (R7). It's undetectable, because nothing is logged.
- **Risk: storage.** At ~5 KB/row and one row per text submission, it's negligible against the Free plan's 500 MB, and bounded by the 30-day purge.

## Acceptance test mapping
| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T03, T04, T05 | unit | `src/lib/llm/interpret.test.ts` "llm-call-log AT1: …"; `src/lib/flows/llm-call-log.test.ts` "AT1 (composed): …"; `src/lib/flows/submit-picks.test.ts` "llm-call-log AT5/AT21/AT27 (on): …" |
| AT2 | T03 | unit | `interpret.test.ts` "llm-call-log AT2: %s" |
| AT3 | T03 | unit | `interpret.test.ts` "llm-call-log AT3: timeout row" |
| AT4 | T03, T04 | unit | `interpret.test.ts` "llm-call-log AT4: no key (%j) → no record"; `llm-call-log.test.ts` "AT4: no key with switch on → nothing scheduled" |
| AT5 | T01, T04, T05 | DB + unit | `supabase/tests/llm_calls.test.sql` `columns_are` + no FKs; `llm-call-log.test.ts` "AT5: row has no raw session id"; `submit-picks.test.ts` composed (on) |
| AT6 | T04 | unit | `llm-call-log.test.ts` "AT6: write rejects → result unchanged, only llm_log_failed logged" |
| AT7 | T04 | unit | `llm-call-log.test.ts` "AT7: hanging write → returns at fetch time, dropped after 5 s, no retry" |
| AT8 | T04 | unit (timing) | `llm-call-log.test.ts` "AT8: p95 on vs off within 50 ms" |
| AT9 | T04 | unit | `llm-call-log.test.ts` "AT9/AT27: failing write leaks nothing (%s)" |
| AT10 | T03 | unit | `interpret.test.ts` "llm-call-log AT10: body byte-identical with and without recorder" |
| AT11 | T02, T04 | unit | `src/lib/core/llm-call-log.test.ts` "AT11: …"; `llm-call-log.test.ts` "AT11: switch %j → no recorder, no deps touched" |
| AT12 | T04 | unit | `llm-call-log.test.ts` "AT12: tests run with the switch off" + "AT12: only server.ts reads LLM_CALL_LOG" |
| AT13 | T01 | DB | `supabase/tests/llm_calls.test.sql` RLS/policies/anon/authenticated × select/insert/update/delete + purge execute denied |
| AT14 | T05, T07 | unit + manual | `submit-picks.test.ts` composed (on): return value carries no hash/text; T07 manual check M3 |
| AT15 | T01, T06 | DB + manual | `llm_calls.test.sql` purge boundary + session deletion; T06 manual check |
| AT16 | T07 | manual | T07 M5 |
| AT17 | T04, T07 | unit + manual | `llm-call-log.test.ts` "AT17: switch off → no deps touched, result unchanged"; plan *Removal* |
| AT18 | T07 | manual | PR review of CLAUDE.md (T07 M7) |
| AT19 | T07 | manual | PR review of `package.json`/lockfile/`.env.example` (T07 M8) |
| AT20 | T07 | manual | T07 M2 |
| AT21 | T03, T05, T07 | unit + manual | `interpret.test.ts` "llm-call-log AT21: text reaches the record only"; `submit-picks.test.ts` "AT21 (LLM_CALL_LOG off): …" and composed (on); T07 M4 (server log) |
| AT22 | T05 | unit | `submit-picks.test.ts` "llm-call-log AT22: blank text with switch on → no OpenAI call, no row (%j)" |
| AT23 | T04 | unit | `llm-call-log.test.ts` "AT23: same session → same hash, other session → different"; Swipe again = new session (*Resolved* 3) |
| AT24 | T02, T01 | unit + DB | `src/lib/core/llm-call-log.test.ts` "AT24: known vectors"; `llm_calls.test.sql` same vector via SQL expression |
| AT25 | T01, T07 | DB + manual | `llm_calls.test.sql` delete-by-session; T07 M6 |
| AT26 | T07 | manual | T07 M6 |
| AT27 | T04, T05 | unit | `llm-call-log.test.ts` "AT9/AT27 …"; `submit-picks.test.ts` composed (on) |

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | `llm_calls` table, purge function, pgTAP, types | sonnet | none | A | todo |
| T02 | Core: outcomes, record types, switch, session hash, `llm_log_failed` | sonnet | none | A | todo |
| T03 | Record hook in `interpretFreeText` | sonnet | T02 | B | todo |
| T06 | Daily cleanup purges `llm_calls` | sonnet | T01 | B | todo |
| T04 | Best-effort recorder flow (`llmCallRecorder`) | sonnet | T03 | C | todo |
| T05 | Wire session id, DB writer and `after()` | sonnet | T01, T04 | D | todo |
| T07 | Docs: CLAUDE.md, preferences AT21/R8, `.env.example`, manual checks | sonnet | T05, T06 | E | todo |

How these run:
- Groups run in order: A → B → C → D → E.
- Tasks within a group touch disjoint files: T01 ∥ T02, and T03 ∥ T06.
- T06 only needs T01, so it can also run alongside C or D.
- In a single checkout, run them one at a time in the table order.

## Questions for the user
Ask these one at a time.
1. **Session hash: plain SHA-256 or peppered?** This is spec A8 / open question 1, which is still open in the approved spec. The plan builds (a).
   - (a) Plain SHA-256 of the session id, no secret. **Recommended.** It matches R14 (one env var) and the SQL lookup/delete works in the dashboard.
   - (b) HMAC with an `LLM_LOG_PEPPER` secret. A second env var, and delete-by-session needs a script. Breaks R14.
   - (c) Hash of session id plus role. Not recommended: it stops grouping by session.
2. **Store the full catalogue prompt in every row?** (spec A6)
   - (a) Yes, the full request as sent (~3–5 KB/row). **Recommended.** Each row is self-contained for judging and it matches R1's "request exactly as sent".
   - (b) Replace the developer prompt with a hash of it. Smaller, but the row no longer shows what the model saw, and it changes R1.
3. **Write timeout before a log row is dropped?** (D5)
   - (a) 5 s with an abort. **Recommended.** Far above a normal insert, and it caps how long a hung write keeps the Vercel function alive.
   - (b) 2 s. Drops a few more rows on a slow DB, with slightly less function time.
   - (c) No timeout. The platform max duration (up to minutes) applies to a hung write. Not recommended.
