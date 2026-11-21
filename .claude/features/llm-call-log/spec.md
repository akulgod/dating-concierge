# LLM call log

Status: building <!-- draft → approved (user only) → building → shipped -->
Slug: llm-call-log
Build order: new (prototype tooling; not in the CLAUDE.md build order)
Depends on: preferences (shipped: `src/lib/llm/interpret.ts`, `src/lib/llm/server.ts`, `src/lib/flows/submit-picks.ts`), core-loop schema conventions (RLS deny-all, server-only data layer)

## Summary
Every time the preferences feature asks OpenAI to interpret a person's free text, the server also writes one row to a new database table: the exact request body, the raw response, latency in ms, the model, an outcome (`ok` or the fallback reason) and a one-way hash of the session id. The owner reads the rows in the Supabase SQL editor to judge by hand how accurate the model is. There is no new screen. Logging is off unless `LLM_CALL_LOG=on`, and is best effort: it must never slow, break or change what the participant sees. **This feature knowingly stores free text in our database, which overrides privacy principle 1, principle 5 (for these rows) and preferences R8. The user has accepted that for this prototype only.** Rows carry a hash of the session id (D4) but no participant, cookie or code.

## Problem & users
- **Owner / maintainer (the user)** is the only person who benefits. They can't currently see what the model returned for a given text, only the final matched cards, so they can't judge whether `gpt-6-luna` at effort `none` picks sensible activities, or how often it falls back and why. `npm run llm:latency` covers only a few canned prompts.
- **Creator and Guest** (anyone who types free text) are affected without a visible change: their text is now kept by us while the switch is on. That is the cost this spec flags. They are not told (D5).
- **Visitor / anonymous:** no access to anything here.

## Scope
**In scope**
- One log row per real OpenAI interpretation attempt, including attempts that fail or time out (D3).
- A table that stores the row, deny-all RLS, a pgTAP test.
- A way to turn logging on and off without a code change (D1).
- A 30-day retention limit enforced by the existing daily cleanup (D2).
- A one-way session hash on each row, and a documented way to find and delete one session's rows (D4).
- A documented SQL query for reviewing rows by hand (D6).
- The one-line amendment to preferences AT21 (D7).

**Out of scope** (this feature)
- Any admin or review UI, auth for one, export, charts or scoring. Review is by SQL in the Supabase dashboard.
- Storing a session code, participant id, picks row id, or any raw identifier. Only the session-id hash (R5).
- Logging chips, IP, user agent, cookies or tokens.
- Logging attempts that made no OpenAI call (`no_key`) or word-matching fallbacks as such (D3).
- Logging anything from other features (swipes, sessions).
- Server logs: `logEvent` and the "never `console.error(err)`" rule stay as they are. Nothing new is written to Vercel logs.
- Automatic accuracy scoring, labelling UI or evals.
- Changing the model, prompt, catalogue or fallback behaviour.
- Deleting rows when their session is deleted (they follow the 30-day rule instead; R11).

**Later**
- A simple labelling column or review page, if hand-judging in SQL gets tedious.
- Removing this feature (drop table, remove hook) once the user has judged accuracy. See R12.

## User stories
- As the owner, I want every real OpenAI call stored with its input, output, latency and outcome so that I can read through them and judge whether the model's picks make sense.
- As the owner, I want logging off by default and switchable in production without a code change so that I can stop collecting free text quickly.
- As the owner, I want to find and delete all rows of one session so that I can honour a request to remove someone's text.
- As a participant, I want the picks screen to behave exactly as before so that logging never makes it slower or makes it fail.

## Decisions (answered by the user, 2026-11-15)
- **D1 Switch.** Opt-in env var `LLM_CALL_LOG=on`. Off by default everywhere (local, CI, Preview, Production). On in Production only while the owner is reviewing.
- **D2 Retention.** 30 days from row creation, purged by the existing daily `db:cleanup`.
- **D3 Which calls.** Only real OpenAI attempts: successes, failures and timeouts. `no_key` makes no row. Word-matching fallbacks are not logged as such; a fallback caused by a failed call shows up as that call's row and outcome.
- **D4 Session link.** A one-way hash of the session id **is** stored on each row. The user chose this against the recommendation of no identifier at all. See R5, R16 to R18 and the residual risk below.
- **D5 Notice.** None. No change to picks copy or `picks-copy.test.ts`. Usage rule: only turn the switch on while you review, and remove the feature before public use.
- **D6 Review.** A saved SQL query in the Supabase SQL editor (query text in *Review query*).
- **D7 Preferences AT21.** Amend to "unless `LLM_CALL_LOG` is on" so it tests the switch-off case. Exact edits in *Test notes*.

## Requirements
- **R1** For each real OpenAI interpretation attempt made by the preferences feature (a request was sent, or was about to be sent and failed or timed out), the system must store one log row containing: the request exactly as sent to OpenAI (model, messages including the participant's trimmed free text and the catalogue prompt, output schema, token cap), the raw response body as received (or none, if no response was received), the time of the call, the latency in ms, the model id, the outcome, and the session hash (R16).
- **R2** The outcome must be `ok`, or exactly one of the fallback reasons that come from a real attempt: `timeout`, `network`, `rate_limit`, `quota`, `auth`, `server_error`, `http_error`, `invalid_response`, `refusal`, `truncated`, `empty`. The outcome stored must be the same one the fallback logic uses for that call.
- **R3** For `ok` rows the system must also store the catalogue slugs the model chose, as returned. When there is no API key (`no_key`) no request is made and the system must not store a row. When the text is empty or whitespace-only no call is made and no row is stored.
- **R4** Latency must be measured from just before the request is sent to just after the response body is fully read, or to the moment the attempt gave up (timeout, network error). Stored as whole milliseconds, 0 or more.
- **R5** A row must not contain a session id, session code, participant id, cookie, token, chips, IP address or user agent, in any column or inside the stored request. The only identifier allowed is the session hash (R16). The only person-related content besides it is the free text itself inside the stored request.
- **R6** Logging must never change what the participant experiences. A submission must succeed, show the same screens, return the same matched activities, and take no longer than it does today by more than 50 ms at the 95th percentile, whether the log write succeeds, fails or hangs.
- **R7** The log write must not be waited on for longer than that. If the write fails or does not finish, the row is dropped. There is no retry and no queue. The failure is reported only as a fixed event name through `logEvent` (new event `llm_log_failed`), never with an error object, the request, the response, the text or the hash.
- **R8** The existing 3 s OpenAI timeout, the strict schema, `store: false` and the fallback to word matching must behave exactly as before. The request sent to OpenAI must be byte-identical with logging on or off.
- **R9** Logging must be controlled by one server-side env var, `LLM_CALL_LOG`, that logs only when its value is exactly `on`. Unset, empty or any other value means off: no row is written and no database call for logging is made. It must be off in CI, local development, Preview and Production unless set explicitly.
- **R10** The table must be unreachable from the browser: deny-all RLS, no policies, no grants for `anon` or `authenticated`. Only server-only code with the secret key can write or read it. No page, route or Server Action may return its contents (including the hash) to any client.
- **R11** Rows older than 30 days must be deleted by the existing daily cleanup job. The limit is counted from the row's creation time. Session expiry and deletion do not affect rows.
- **R12** The owner must be able to delete all rows at once with one documented SQL statement, and to remove the feature by turning the switch off and dropping the table. Neither needs a code change to the preferences flow.
- **R13** When built, `CLAUDE.md` must be updated as listed in *CLAUDE.md changes* so the principles no longer claim free text is never stored.
- **R14** The feature must add no new dependency, no new hosted service, and exactly one new environment variable (`LLM_CALL_LOG`). In particular the hash needs no secret (A8).
- **R15** The owner must be able to review rows with a documented query that lists, newest first, the free text, the chosen slugs (or the outcome), and the latency, readable without parsing JSON by hand.
- **R16** Each row must carry a session hash: the lowercase hex SHA-256 (64 chars) of the session id's canonical text form (lowercase, hyphenated UUID, UTF-8 bytes). The hash is computed on the server, outside the stored request. Both participants of one session produce the same hash; different sessions produce different hashes.
- **R17** The owner must be able to find and delete all rows of one session with one documented SQL statement each, given the session id (see *Session lookup and deletion*). Deleting a session's rows must not require the code or any participant data.
- **R18** The session hash must never appear in server logs, `logEvent` fields, analytics events, error messages, thrown errors, or any response to a client. It is written to the table only.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Free text (up to 200 chars, may hold anything, including personal data about the author or a third party), inside the stored request | Participant's submission | Owner, via Supabase dashboard / secret-key access. Nobody in the app. Also OpenAI, as before | **30 days then deleted** by the daily cleanup (D2). Overrides principle 5 and preferences R8 for these rows |
| Catalogue prompt and schema sent with it (public product content) | Our database | Owner | Same as the row |
| Raw OpenAI response (may echo the text in an invalid or refused response) | OpenAI | Owner | Same as the row |
| Chosen slugs, outcome, latency ms, model id, timestamp | Derived | Owner | Same as the row |
| **Session hash** (SHA-256 of the session id) | Derived from the session | Owner | Same as the row; also deletable per session (R17) |
| Session code, participant id, chips, IP, user agent, cookies | **Not collected** | n/a | n/a |

Note: Supabase (our hosted database) and its backups are processors for these rows. Backup retention on the Free plan is outside this spec. See open question 1.

## Session hash: what it does and the residual risk
- **Why it is allowed to be this simple (A8).** The session id is a random UUID (generated by the database, 122 random bits) and is separate from the link code that works as the capability. A SHA-256 of a random 122-bit value cannot be reversed or guessed from the hash alone, so a pepper adds nothing against someone who only sees the hash. A pepper would need a second env var (a secret to store in Vercel and the cleanup job); plain SHA-256 needs none. Recommended and specified: plain SHA-256, no pepper.
- **What it lets the owner do.** Group the two participants' rows of one session; find and delete one session's rows when the session id is known (R17).
- **Residual risk, stated honestly.**
  1. While a session still exists (up to 7 days, plus up to 1 day before cleanup), anyone with database access can compute `sha256(sessions.id)` and join rows to that session, and from there to its participant hashes, picks and swipes. After the session is deleted that join is impossible, but rows (up to 30 days) still show which texts belonged to the same session.
  2. A row is therefore not anonymous: it is pseudonymous at best, and free text may itself identify someone. The hash does not make the text safe to keep.
  3. The owner's own database access is the single point of protection (Supabase account, secret key, backups). Anyone who gets it can read all texts and group them by session.
  4. A request from a participant to delete their text can only be honoured if the owner learns the session id. The participant knows only the link code, so the owner would look up the id from the code while the session still exists (up to 7 days). After that, the owner can't match a person to rows, only wipe all (R12) or wait for the 30-day purge.
  5. Leaking the hash does not leak the link: the hash can't be turned back into the session id or the code.

## Session lookup and deletion (documented SQL, for the plan to include verbatim)
Given a link code, find the session id (only works while the session exists):
```sql
select id from sessions where code = '<code>';
```
Delete one session's rows, given its id:
```sql
delete from llm_calls
where session_hash = encode(sha256(convert_to('<session-uuid>', 'UTF8')), 'hex');
```
Delete all rows:
```sql
delete from llm_calls;
```
(Column and table names are the proposed ones in *Proposed design*; the planner may adjust them, but the hash definition in R16 is fixed. The lookup column name for the code must be checked against the real schema by the planner.)

## Review query (D6; saved in the Supabase SQL editor, not a file in the app)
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
The planner must check the `messages` index against the real request shape and fix the path if the user text is not the second message.

## Privacy & safety review
Principles from `CLAUDE.md`:

1. **No personal data.** **Knowingly overridden for this feature (user's explicit decision).** Free text can contain names, phone numbers or sensitive details about the author or someone else ("my ex Sam hates bowling"), and we now store it, plus a hash that groups it by session (D4). Mitigations that remain: no raw session, participant or code is stored (R5); the table is deny-all and server-only (R10); logging is off by default and can be switched off at once (R9, R12); the text is still 200 chars at most; no chips or metadata are stored; the hash is never logged or sent to a client (R18). See *Session hash* for the residual risk.
2. **Nobody sees the other person's individual swipes.** Unaffected. No swipe data is logged. The shared hash lets the owner see that two texts came from one session, but not who wrote which text (no participant id) and never swipes.
3. **Results only after both finish.** Unaffected. The log is never shown in the app, and writes happen at picks time, before any swipe.
4. **Links unguessable, exactly 2 people.** Unaffected. The stored hash is not the code and cannot be turned into it (R5, R16).
5. **Short retention.** **Knowingly overridden for these rows.** Rows outlive the 7-day session. Mitigation: a hard limit of 30 days, enforced by the daily job (R11), plus manual wipes (R12, R17). Note the combined picture: OpenAI may already keep the same text up to 30 days (D9a), so 30 days on our side adds a second copy for about the same period, not a longer one.
6. **Server-only data access.** Complied with: RLS on, no policies, no grants; written and read only with the secret key from `server-only` code (R10). The browser still never talks to Supabase.
7. **Analytics cookieless and URL-masked.** Unaffected. No analytics event or prop may carry log content or the hash (R18).

Other rules touched:
- **Preferences R8** ("raw text never stored in the database, never logged, same for prompt and raw response") is overridden for the database only, not for server logs. The "never `console.error(err)` in preferences code" rule and the `logEvent` fixed-names rule stay in force. Nothing from a row may be written to Vercel logs, error tracking or analytics (R7, R18).
- **Preferences R26** (what the request may contain) is unaffected: logging reads the request, it does not add to it (R8).
- **Preferences AT21** ("text never appears in the database") is amended per D7. See *Test notes*.

Abuse scenarios considered:
- **Stalking / identifying someone:** someone types a target's name or phone number to learn something. They get nothing back: logs are never shown to anyone in the app. A row can be joined to a session only by someone with database access, and only while that session exists. Only the owner can read rows.
- **Retaliation or harassment text:** hateful or threatening text is stored where only the owner can see it. The owner should not use a row or its hash to find or contact anyone. If abusive content shows up in review, the owner can delete the session's rows (R17).
- **Sharing someone's data without consent:** a third party's details typed by a participant are now stored by us without that person's consent. This is the core risk the user accepted. It is why the switch defaults off, retention is capped, and the feature is labelled a prototype to be removed (R9, R11, R12).
- **Re-identification through the hash:** within the session's 7 days, hash + sessions table links a text to a session. Anyone who could do this already holds the secret key and the session data. Not a new exposure to outsiders; it is a new convenience for insiders and a pseudonymous trail after session deletion (residual risk 1 to 2).
- **Prompt injection filling the table:** an attacker could submit many texts to bloat the table. Writes only happen on real OpenAI attempts, which already cost money and are limited to one per participant submission; the 30-day purge and the 200-char text cap bound the size. Per-row size is bounded by the request (~ catalogue + 200 chars) and the response (500 output tokens).
- **Log content leaking through the dashboard:** the owner's Supabase account is the single point of access. Out of scope; flagged in open question 1.
- **Stored text echoed back to users:** the model's raw response is stored only; nothing from a row is shown to any participant (R10).

## Acceptance tests
Automated unless marked *Manual*. DB tests are pgTAP; flow tests use fakes. "Switch on" means `LLM_CALL_LOG=on`.

- **AT1** (R1, R2, R3, R4, R16) Given the switch on and a fake OpenAI returning a valid response choosing `["bowling"]` after 120 ms, When a participant submits text "bowling or karaoke", Then exactly one row is written whose request holds the text and catalogue prompt, whose response is the raw body, whose model is the current `LLM_MODEL.id`, whose latency is within the fake's delay (about 120), whose chosen slugs are `["bowling"]`, whose outcome is `ok`, and whose session hash equals the SHA-256 hex of that session's id.
- **AT2** (R2) Given the switch on and the fake returning, in turn, a timeout, a network error, HTTP 429 rate limit, HTTP 429 quota body, 401, 403, 500, 503, a non-JSON body, a refusal, a cut-off response (`finish_reason: length`) and empty content, When each is submitted, Then each writes one row with the matching outcome (`timeout`, `network`, `rate_limit`, `quota`, `auth`, `auth`, `server_error`, `server_error`, `invalid_response`, `refusal`, `truncated`, `empty`) and the same outcome that `logEvent` reports for the fallback.
- **AT3** (R1, R4) Given the fake never answering and a 3 s timeout, When the call times out, Then a row is written with outcome `timeout`, no response, and latency between 3000 and 3200 ms.
- **AT4** (R3) Given no `OPENAI_API_KEY` and the switch on, When text is submitted, Then no row is written, no logging database call is made, and the word-matching fallback still produces the matched activities.
- **AT5** (R5) Given the switch on, When any row is inspected (pgTAP column check plus a flow test), Then the table has no column for session id, session code, participant, cookie, chips, IP or user agent (the only identifier column is the hash), and the stored request and response contain neither the session id, the code nor a participant id.
- **AT6** (R6, R7) Given the switch on and the database write failing (error), When a participant submits text, Then the submission succeeds, matched activities and screens are identical to the switch-off case, and the only server log line from the failure is `[preferences] llm_log_failed`.
- **AT7** (R6, R7) Given the switch on and a database write that never completes, When a participant submits text, Then the submission still completes, no later than the fake's response time plus 50 ms, and no row is retried.
- **AT8** (R6) Given 50 submissions with logging on and 50 with logging off against the same fake, When their durations are compared, Then p95 differs by at most 50 ms.
- **AT9** (R7, R18) Given a failing write whose error message contains the user's text and the session hash, When the failure is handled, Then no log output, thrown error or return value contains that text, the request, the response or the hash.
- **AT10** (R8) Given the same text and catalogue, When the outbound request is captured with the switch on and off, Then the bodies are byte-identical, `store: false` is present, and the timeout and fallback results are unchanged.
- **AT11** (R9) Given `LLM_CALL_LOG` unset, empty, `off`, `ON`, `true`, `1` or any other value except exactly `on`, When text is submitted, Then no log row is written and no database call for logging is made (verified with a spy on the writer).
- **AT12** (R9) Given CI running the test suite without setting the variable, When tests run, Then no test writes a row (default off).
- **AT13** (R10) Given a pgTAP test connecting as `anon` and `authenticated`, When each tries to select, insert, update or delete on the log table, Then every attempt is denied, and RLS is enabled with zero policies.
- **AT14** (R10, R18) Given the switch on and a Visitor, Creator and Guest session, When every page, Server Action response and analytics payload is inspected after a logged submission, Then none contains log row content or the session hash.
- **AT15** (R11) Given rows aged 29 days 23 hours and 30 days 1 hour (fixture ids only), When `db:cleanup` runs, Then the first remains and the second is deleted. Session deletion has no effect on either.
- **AT16** (R12) Given rows exist, When the documented wipe statement is run, Then all rows are gone. *Manual*, in local Supabase.
- **AT17** (R12) Given the switch turned off and the table dropped by a later migration, When a participant submits text, Then the flow works with no code change (the logging path is skipped before touching the database).
- **AT18** (R13) Given the build PR, When `CLAUDE.md` is read, Then it contains the changes listed in *CLAUDE.md changes*. *Manual*, PR review.
- **AT19** (R14) Given the diff, When `package.json`, lockfile and env docs are inspected, Then no new dependency or hosted service appears and the only new env var is `LLM_CALL_LOG` (no hash secret). *Manual*, PR review.
- **AT20** (R15) Given three logged rows, When the documented review query is run in the Supabase SQL editor, Then it lists them newest first with text, chosen slugs or outcome, and latency in ms, in plain columns. *Manual*.
- **AT21** (R1, R5, R18) Given a logged submission containing "call me on 07700 900123", When the row and the Vercel/server logs are read, Then the number appears in the row's request only, never in any server log line, analytics event or error message.
- **AT22** (R1, R3) Given a participant who submits no text or text that is only whitespace, and the switch on, When they submit picks, Then no OpenAI call is made and no row is written.
- **AT23** (R16) Given two participants of one session who both submit text, and a third submission from a different session, When the rows are read, Then the first two share the same session hash, the third has a different one, and no other value links any row to a session or person. If "Swipe again" creates a new session, its rows get a new hash; if it reuses the session id, they share the old one (the plan states which).
- **AT24** (R16) Given a known session id, When the hash is computed by the code and by the documented SQL expression `encode(sha256(convert_to(id::text, 'UTF8')), 'hex')`, Then both give the same 64-character lowercase hex string.
- **AT25** (R17) Given rows for sessions S1 (2 rows) and S2 (1 row), When the documented delete-by-session statement is run for S1's id, Then S1's rows are gone and S2's row remains. *Manual* in local Supabase, or pgTAP.
- **AT26** (R17) Given a link code and a live session, When the documented lookup statement is run, Then it returns the session id, from which the hash can be derived. *Manual*.
- **AT27** (R18) Given the switch on, When a normal flow runs, a write fails, and a pgTAP/flow check scans the logEvent fields and the Server Action return values, Then the hash is in none of them.

### Test notes
- **Preferences AT21 (D7), exact edits for the build:**
  1. In `.claude/features/preferences/spec.md` line 242 (AT21): change "When the database is inspected and the server logs for each request are read, Then neither the text nor the number appears." to "With `LLM_CALL_LOG` unset (off), when the database is inspected and the server logs for each request are read, Then neither the text nor the number appears. When `LLM_CALL_LOG` is on, the text may appear only in the `llm_calls` row (see llm-call-log AT21), never in server logs." Add a line to R8 in the same file: "Superseded for the database by llm-call-log when `LLM_CALL_LOG` is on."
  2. In `src/lib/flows/submit-picks.test.ts` (`AT21: the text never reaches logs or any dep except matchInterests`, line ~187): keep as is for the switch-off case, rename the test to "AT21 (LLM_CALL_LOG off): ..." and add an assertion that, with the switch off, the injected log recorder/writer is never called.
  3. In `src/lib/llm/interpret.test.ts` (`AT21: never logged`, line ~262): leave the server-log assertions unchanged (still true with the switch on); add a comment that the database part of preferences R8 is superseded when `LLM_CALL_LOG` is on.
  4. Any new test that writes a row must set the switch explicitly inside the test and reset it after.
- AT7 and AT8 need an injected writer so the flow stays free of `server-only` and db imports, consistent with `src/lib/flows/` rules.
- Hash helper: put the pure function (`sessionIdHash(id)`) in `src/lib/core/` with a Vitest test (AT24), using Node's built-in `crypto` (no dependency).

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1  | AT1, AT3, AT21, AT22 |
| R2  | AT1, AT2 |
| R3  | AT1, AT4, AT22 |
| R4  | AT1, AT3 |
| R5  | AT5, AT21 |
| R6  | AT6, AT7, AT8 |
| R7  | AT6, AT7, AT9 |
| R8  | AT10 |
| R9  | AT11, AT12 |
| R10 | AT13, AT14 |
| R11 | AT15 |
| R12 | AT16, AT17 |
| R13 | AT18 |
| R14 | AT19 |
| R15 | AT20 |
| R16 | AT1, AT23, AT24 |
| R17 | AT25, AT26 |
| R18 | AT9, AT14, AT21, AT27 |

## CLAUDE.md changes (apply in the build PR)
1. **Principle 1:** add an exception for this feature: "Exception (llm-call-log, prototype): when `LLM_CALL_LOG=on`, the preferences free text and OpenAI's raw response are stored in `llm_calls` together with a SHA-256 hash of the session id, and deleted after 30 days. Overrides the 'never stored or logged by us' wording above. Remove with the feature." Also change "it's never stored or logged by us" in the same principle so it isn't contradicted.
2. **Principle 5:** add a known exception: llm-call-log rows live up to 30 days, independent of the 7-day session expiry.
3. **Gotcha "Never `console.error(err)` in preferences code":** keep verbatim; add that `llm_log_failed` is a fixed `logEvent` name, that the log table is the only place text may land (never server logs), and that the session hash is never logged or sent to a client.
4. **Gotcha / architecture:** note that `interpret.ts` takes an injected recorder (like `fetch`), `server.ts` is the only place that wires the DB writer and reads the switch, and that `store: false` and the request body are unaffected.
5. **Stack/commands:** add `LLM_CALL_LOG` to the OpenAI bullet (server-only; value `on` only; never in CI or `NEXT_PUBLIC_*`; off in Preview; on in Production only while reviewing) and note that `db:cleanup` also purges `llm_calls`.
6. **Current status:** add one line saying the LLM call log is a prototype and is to be removed after accuracy review.
7. **Deploy order:** schema (`npx supabase db push`) before setting the switch in Vercel.

## Proposed design (minimal; for the planner to refine)
- **Table** `llm_calls`: id, created_at, model, outcome (check constraint on the fixed list in R2), latency_ms (>= 0), session_hash (text, 64-char hex check), request (jsonb), response (text, nullable, raw body so malformed or non-JSON bodies are kept), chosen_slugs (text[], nullable). Index on `session_hash` and on `created_at`. RLS on, no policies, grants revoked, per migration conventions. pgTAP test in `supabase/tests/`, scoped to its own fixture rows. No foreign keys (the hash must survive session deletion).
- **Hash:** `sha256(session id text)` in hex, computed with Node `crypto` in `src/lib/core/`, passed to the recorder by the submit flow, which already knows the session. No pepper (A8).
- **Hook:** `interpretFreeText` already sees status, raw body, outcome and timing. It gains an optional injected recorder in `InterpretOptions` (same pattern as `fetch`), called with a plain object once per real attempt after the outcome is known. It must not alter the return value, throw, or be awaited beyond R6. `server.ts` supplies the recorder (DB insert via `src/lib/db/`) only when `LLM_CALL_LOG` is exactly `on`.
- **Fire-and-forget on Vercel:** work not awaited can be cut off when the response ends. The planner should pick a mechanism that lets the write finish after the response without delaying it (Next 16 has `after()`; read `node_modules/next/dist/docs/` first) and say what happens on a dropped write: the row is lost, which is acceptable (R7).
- **Cleanup:** extend `scripts/db-cleanup.mjs` with `delete from llm_calls where created_at < now() - interval '30 days'`. No new workflow.

## Proposed copy
None. No user-facing text changes (D5).

## Assumptions
- **A1:** "Every OpenAI call" means every real attempt made through `matchInterests` for a non-empty text. One row per attempt, since there are no retries.
- **A2:** Word-matching fallback results are not stored as such. A fallback caused by a failed call is represented by that call's row and its outcome (D3).
- **A3:** Logging is opt-in, default off, controlled by `LLM_CALL_LOG=on` (D1). Preview deployments share the hosted database, so turning it on there would write to the same table; the owner leaves it off in Preview.
- **A4:** Retention is 30 days from creation, matching OpenAI's default window (D2).
- **A5:** Reviewing is a saved SQL query in the Supabase dashboard; no UI is built (D6).
- **A6:** The request is stored as sent, including the full catalogue prompt (about 25 rows of public text) on every row. That wastes space but keeps the row self-contained for judging; if size matters the planner may store a catalogue hash instead (owner's call).
- **A7:** Concurrency and ordering of rows don't matter; there is no uniqueness rule.
- **A8:** **Assumption A8:** the session hash is plain SHA-256 of the session id, with no pepper, so no second env var is needed. This holds because the session id is a random UUID and is not the link code. See open question 1.

## Open questions
Only one remains (questions D1 to D7 are decided above):

1. **Session hash: plain SHA-256 or SHA-256 with a secret pepper (A8)?**
   - (a) Plain SHA-256 of the session id, no secret. One fewer env var, simple SQL to find and delete a session's rows (R17). **Recommended.** Safe because the id is a random UUID, not guessable from the hash.
   - (b) HMAC-SHA-256 with a server-side secret (`LLM_LOG_PEPPER`). A leaked table can't be joined to sessions without the secret, but a second env var must be set in Vercel and kept, and the delete-by-session SQL can't be run in the dashboard without the secret (needs a script). Breaks R14's "one env var".
   - (c) Hash the session id together with the participant role, so each person's rows are separate. Not recommended: it stops grouping two texts by session, and the role is a participant identifier.
   - Separate matter, for you to decide (no legal conclusion drawn here): whether storing free text that can contain personal data, tied to a session hash, and held in Supabase backups, creates any data-protection or erasure obligation for your intended audience and region. This stays open while the feature is a prototype; the spec's mitigation is the off-by-default switch and the 30-day purge.

## History
- 2026-11-15 draft written (prototype request: knowingly overrides principles 1 and 5 and preferences R8, user accepted)
- 2026-11-15 revised with the user's answers: D1 opt-in env var, D2 30 days, D3 real attempts only, D4 session-id hash stored (against recommendation), D5 no notice, D6 saved SQL query, D7 amend preferences AT21. Added R16 to R18, AT24 to AT27, residual-risk section, lookup/delete SQL. Removed `no_key` from outcomes. Added A8 (plain SHA-256) as the one remaining question.
- 2026-11-21 real-places: in places sessions the logged per-person request and response include the query instruction and the model's `query`; R8 (on/off byte-identical) still holds; the ranking call is never logged.
