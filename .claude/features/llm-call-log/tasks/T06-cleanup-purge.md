# T06: Daily cleanup purges `llm_calls`

Feature: llm-call-log
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01
Covers: AT15 (end to end, manual; rule tested in T01)

## Goal
`npm run db:cleanup`, which the daily GitHub Actions workflow runs, also deletes `llm_calls` rows older than 30 days by calling `purge_old_llm_calls()`. A failure in either step never stops the other step.

## Context to read first
- `CLAUDE.md` (Current status: daily cleanup workflow; Commands: `db:cleanup`)
- `.claude/features/llm-call-log/spec.md` (R11, AT15)
- `scripts/db-cleanup.mjs`, `.github/workflows/cleanup.yml`
- The T01 migration (`purge_old_llm_calls()` returns the number of rows deleted)

## Design (copied from plan.md)
`scripts/db-cleanup.mjs`:
1. Update the header comment: "Deletes sessions that expired more than a day ago (cascades to participants, picks and swipes) and llm-call-log rows older than 30 days (llm-call-log R11)."
2. Keep today's expired-session delete first, unchanged in logic. On error, print `Cleanup failed: <error.message>` and remember the failure, **without exiting yet**. On success, print `Deleted <n> expired session(s).` as today.
3. Then **always** run `const { data, error } = await db.rpc("purge_old_llm_calls")`.
   - On error, print `LLM call log purge failed: <error.message>` and remember the failure.
   - On success, print `Deleted <data> LLM call log row(s) older than 30 days.`
4. Finally `process.exit(1)` if either step failed.
- Postgres messages for a delete or an rpc call never quote row contents, so printing `error.message` is fine here. Never print `error.details` or rows.
- This ordering means a missing function (merged before `npx supabase db push`, or after the feature is removed) never stops the 7-day session retention.

`.github/workflows/cleanup.yml`: change the comment only. "Enforces the 7-day retention rule on the hosted database" becomes "Enforces the 7-day session retention rule and the 30-day llm_calls retention rule (llm-call-log) on the hosted database". No change to triggers, steps or secrets.

## Files
- Modify: `scripts/db-cleanup.mjs`, `.github/workflows/cleanup.yml`

## Steps
1. Edit the script and the workflow comment as designed.
2. `npm run check` (lint covers `.mjs`), `npm test`.
3. Do the manual check below against local Supabase.

## Tests
The 30-day rule itself is tested in pgTAP (T01: 29d23h kept, 30d1h purged). The script can't be unit-tested (top-level effects), so this one is manual and goes in the PR:

**Manual check M-T06 (AT15 end to end), local Supabase:**
1. `psql postgresql://postgres:postgres@127.0.0.1:55322/postgres` and run:
   ```sql
   insert into llm_calls (id, created_at, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values
     ('ffffffff-0000-0000-0000-0000000000f1', now() - interval '29 days 23 hours', 'gpt-6-luna', 'ok', 100, repeat('a', 64), '{}', '{}', '{}'),
     ('ffffffff-0000-0000-0000-0000000000f2', now() - interval '30 days 1 hour',  'gpt-6-luna', 'ok', 100, repeat('a', 64), '{}', '{}', '{}');
   ```
2. `npm run db:cleanup`.
   - Expected: prints `Deleted <n> expired session(s).` and `Deleted 1 LLM call log row(s) older than 30 days.` (or more if older local rows exist), and exits 0.
3. `select id from llm_calls where id in ('ffffffff-0000-0000-0000-0000000000f1','ffffffff-0000-0000-0000-0000000000f2');`
   - Expected: only `…f1`.
4. Clean up with `delete from llm_calls where id = 'ffffffff-0000-0000-0000-0000000000f1';`.
5. Failure isolation (optional): temporarily point the script at a database without the function, or test this before running `migration up` on a fresh DB.
   - Expected: the session step still prints its line, the purge step prints `LLM call log purge failed: …`, and the exit code is 1.

## Done when
- [ ] `npm run check` passes; `npm test` passes
- [ ] Manual check M-T06 steps 1–4 done locally, result noted below (or noted as "left for PR" if no local DB)
- [ ] One commit on the feature branch: `T06: Daily cleanup purges llm_calls`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- A new workflow, schedule or secret.
- Changing the session-expiry rule.

## Notes / blocked reason

M-T06 steps 1-4 done on local Supabase: output "Deleted 0 expired session(s)." and "Deleted 1 LLM call log row(s) older than 30 days.", exit 0; only ...f1 remained, then deleted. Step 5 (failure isolation) not run.
