# T07: Docs: CLAUDE.md, preferences AT21/R8, `.env.example`, manual checks

Feature: llm-call-log
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T05, T06
Covers: AT18, AT19 (docs side), preferences AT21/R8 edits (spec D7, *Test notes* edit 1); lists manual checks for AT14, AT16, AT20, AT21, AT25, AT26

## Goal
The project docs no longer claim the free text is never stored:
- CLAUDE.md has the seven changes from the spec;
- the preferences spec's AT21 and R8 are amended;
- `.env.example` documents `LLM_CALL_LOG`.

The final gates pass, and the PR's manual checks are written down.

## Context to read first
- `CLAUDE.md` (all of it; you're editing it)
- `.claude/features/llm-call-log/spec.md` (*CLAUDE.md changes*, *Test notes*, AT14–AT27)
- `.claude/features/llm-call-log/plan.md` (*Owner SQL*, *Removal*, *Ops & config*)
- `.claude/features/preferences/spec.md` lines 94 (R8) and 242 (AT21)
- `.env.example`

**Before you start:** check that `git status` shows no uncommitted `CLAUDE.md` change from before this feature (the user's "Ask questions one at a time" line). If it's still uncommitted, stop and ask the main session to commit it separately first. It must not land in this task's commit.

## Design (copied from plan.md / spec)
### CLAUDE.md: exact edits
1. **Principle 1** (line starting `1. **No personal data.**`):
   - Replace the sentence `Exception: the preferences free text (≤ 200 chars) is sent to OpenAI to choose catalogue cards; it's never stored or logged by us.` with `Exception: the preferences free text (≤ 200 chars) is sent to OpenAI to choose catalogue cards; it's never logged by us, and stored by us only under the llm-call-log exception below.`
   - Then add an indented sub-bullet: `- Exception (llm-call-log, prototype): when \`LLM_CALL_LOG=on\`, the preferences free text and OpenAI's raw response are stored in \`llm_calls\` together with a SHA-256 hash of the session id, and deleted after 30 days. Remove with the feature.`
   - The spec's sentence "Overrides the 'never stored or logged by us' wording above" is dropped on purpose, because the wording it refers to is changed by this same edit. Mention that in the PR.
2. **Principle 5:** add a sub-bullet after the OpenAI known-exception bullet: `- Known exception (llm-call-log, prototype): \`llm_calls\` rows live up to 30 days from creation, independent of the 7-day session expiry and of session deletion. The daily \`db:cleanup\` purges them via \`purge_old_llm_calls()\`.`
3. **Gotcha "Never `console.error(err)` in preferences code":** keep the bullet verbatim and append: ` \`llm_log_failed\` is the fixed \`logEvent\` name for a dropped call-log write. The \`llm_calls\` table is the only place free text may land (never server logs, error messages or analytics), and the session hash (\`sessionIdHash\`) is never logged, thrown or sent to a client. The scheduled log write must never reject: Next logs rejected \`after()\` callbacks, and Postgres errors quote the failing row.`
4. **Architecture, `src/lib/llm/` bullet:** add a sub-bullet after the "`interpret.ts` takes the key and `fetch` as parameters…" line: `- \`interpretFreeText\` also takes an optional injected \`record\` (like \`fetch\`), called once per real attempt (never for \`no_key\`) with the request object, raw response, latency, model and outcome. \`server.ts\` is the only reader of \`LLM_CALL_LOG\` and the only place that wires the DB writer: \`llmCallRecorder\` (\`src/lib/flows/llm-call-log.ts\`) scheduled with \`after()\` from \`next/server\`, writing through \`insertLlmCall\` (\`src/lib/db/llm-calls.ts\`). The request body and \`store: false\` are identical with logging on or off.`
   - In the **Schema** bullet, append: `\`llm_calls\` (llm-call-log prototype: request/response/outcome/latency/session hash; no FKs; 30-day purge function \`purge_old_llm_calls()\`).`
5. **Stack, OpenAI API bullet:** add a sub-bullet: `- \`LLM_CALL_LOG\` (llm-call-log prototype) is server-only and logs only when exactly \`on\`. Never in CI (\`ci.yml\`), claude.ai/code environment variables or \`NEXT_PUBLIC_*\`; off in Preview (it shares the hosted database); on in Production only while the owner reviews accuracy. The owner's SQL (review query, find/delete one session's rows, wipe, removal) is in \`.claude/features/llm-call-log/plan.md\`.`
   - **Commands:** change `` `npm run db:cleanup` (deletes sessions expired for over a day). `` to `` `npm run db:cleanup` (deletes sessions expired for over a day, and `llm_calls` rows older than 30 days). ``
6. **Current status:** add a paragraph after the live-match line: `The LLM call log (\`LLM_CALL_LOG=on\` stores free text and OpenAI responses in \`llm_calls\` for 30 days) is a prototype tool, to be removed once the owner has judged the model's accuracy; its spec and plan are in \`.claude/features/llm-call-log/\`.`
7. **Deploy order gotcha:** append to the "Deploy order for schema plus env changes" bullet: ` For llm-call-log: \`npx supabase db push\` (creates \`llm_calls\` and \`purge_old_llm_calls\`) before merging, because the daily cleanup from \`main\` calls the function, and before setting \`LLM_CALL_LOG=on\` in Vercel Production.`

### `.claude/features/preferences/spec.md`
- **Line 242 (AT21):** replace `When the database is inspected and the server logs for each request are read, Then neither the text nor the number appears.` with `With \`LLM_CALL_LOG\` unset (off), when the database is inspected and the server logs for each request are read, Then neither the text nor the number appears. When \`LLM_CALL_LOG\` is on, the text may appear only in the \`llm_calls\` row (see llm-call-log AT21), never in server logs.` Leave the rest of the line unchanged.
- **Line 94 (R8):** append to the end of the R8 line: ` Superseded for the database by llm-call-log when \`LLM_CALL_LOG\` is on.`

### `.env.example`
Append:
```
# Server only. Prototype LLM call log (.claude/features/llm-call-log): logs only when the
# value is exactly "on", storing the free text and OpenAI's raw response in llm_calls for
# 30 days. Leave unset locally, in CI, cloud sessions and Preview (it shares the hosted
# database); set "on" in Vercel Production only while reviewing. Never NEXT_PUBLIC_*.
LLM_CALL_LOG=
```

## Files
- Modify: `CLAUDE.md`, `.claude/features/preferences/spec.md`, `.env.example`

## Steps
1. Make the edits above exactly.
2. Run the final gates: `npm run check`, `npm test`, `npm run build`, `npm run db:test` (local Supabase running).
3. Paste the manual checks below into this file's Notes, with results for any you could run, so the main session can copy them into the PR.

## Tests
No new automated tests. These are the manual checks for the PR. In a cloud session, list them as unverified for the user.

Setup for M1–M6: local Supabase running with the T01 migration applied. In `.env.local` (the user edits it), set a real `OPENAI_API_KEY` and `LLM_CALL_LOG=on`. Run `npm run dev`. Open two browsers (creator and guest) and complete picks in both with text. Make one of the texts "call me on 07700 900123".

- **M1 (smoke):** both submissions land on the usual next screen with no visible change.
  - `select count(*) from llm_calls where created_at > now() - interval '10 minutes';` is 2.
- **M2 (AT20):** run the *Review query* from plan.md in psql or Supabase Studio (`http://127.0.0.1:55323`).
  - Expected: rows newest first, with `created_at`, an 8-char `session`, `outcome`, `latency_ms`, `free_text` (plain text, not JSON) and `chosen_slugs`.
  - Both rows of the session show the same `session` value.
- **M3 (AT14):** in devtools, look at the HTML of `/s/<code>` after submission and the Network response of the picks POST (RSC payload), for both browsers. Search them for the text "07700" and for the first 8 hex chars of the hash from M2.
  - Expected: neither appears anywhere.
  - Visitor: open the same link in a third browser or private window, which shows the `full` screen. Search its HTML and RSC payload the same way. Expected: neither the text nor the hash prefix appears.
  - Also confirm no new Vercel Analytics event was added (`git diff main -- src/app/analytics.tsx` is empty).
- **M4 (AT21, server log):** read the `npm run dev` terminal output for the whole run.
  - Expected: no line contains "07700", "call me" or the hash. At most `[preferences] llm_fallback:*` or `[preferences] llm_log_failed` lines.
- **M5 (AT16):** run `delete from llm_calls;`, then `select count(*) from llm_calls;`.
  - Expected: 0.
- **M6 (AT26, AT25):**
  - Create another session and submit text in both browsers.
  - `select id from sessions where code = '<code>';` returns one uuid (AT26).
  - Run the documented find-by-session query with that uuid: it returns that session's 2 rows.
  - Create a third session with one text submission.
  - Run the documented delete-by-session statement for the first uuid. Expected: its 2 rows are gone and the third session's row remains (AT25; also covered by pgTAP).
- **M7 (AT18):** in the PR diff, CLAUDE.md contains edits 1–7 above.
- **M8 (AT19):**
  - `git diff main -- package.json package-lock.json` is empty.
  - `.env.example` gains only `LLM_CALL_LOG`.
  - No hash secret or pepper var appears anywhere (`git grep -n PEPPER` is empty).
- **M9 (switch off):** unset `LLM_CALL_LOG`, restart `npm run dev`, and complete picks with text in a new session.
  - Expected: no new `llm_calls` row.

## Done when
- [ ] CLAUDE.md, the preferences spec and `.env.example` match the edits above
- [ ] `npm run check`, `npm test` and `npm run build` pass; `npm run db:test` passes
- [ ] The manual check list (M1–M9, plus M-T06 from T06) is in Notes, each marked done/result or "for the user"
- [ ] One commit on the feature branch: `T07: Docs for llm-call-log and manual checks`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Setting `LLM_CALL_LOG` in Vercel, `npx supabase db push`, or opening the PR. Those are the user's and main session's steps (deploy order in plan.md *Ops & config*).
- Changing the spec's `Status:`. The main session does that.

## Notes / blocked reason
- Edits 1-7 applied to CLAUDE.md, AT21/R8 amended in the preferences spec, `LLM_CALL_LOG=` added to `.env.example`.
- The spec's sentence "Overrides the 'never stored or logged by us' wording above" was dropped on purpose (edit 1 changes that wording); mention in the PR.
- Gates passed: `npm run check`, `npm test` (383), `npm run build`, `npm run db:test`.
- Manual checks M1-M6 and M9 (need a real OPENAI_API_KEY, `LLM_CALL_LOG=on` and two browsers): for the user, not run. Also M-T06 from T06: for the user.
- M7 (CLAUDE.md edits 1-7 in the diff): done, verified in the diff.
- M8 (AT19): `.env.example` gains only `LLM_CALL_LOG`; package.json untouched by this task; run `git diff main -- package.json package-lock.json` and `git grep -n PEPPER` for the PR.
- M3 also: `git diff main -- src/app/analytics.tsx` should be empty.
