# T02: User: data controls, latency run (AT51), spending limit

Feature: preferences
Status: todo <!-- todo → in-progress → done | blocked -->
Model: user (manual). Not for the implementer agent. The user does the steps; the main session records the results below and sets the status.
Depends on: T01
Covers: AT51; D9 (account data controls), D12 (spending limit)

## Goal
The user confirms, with their own OpenAI account, that:
- the account's data controls match what T01 verified;
- `gpt-5-mini` passes the latency check;
- a spending limit is in place before the key reaches production.

No build task (T03+) starts until this is `done`. Exception: the user explicitly chooses option (b) in plan.md question 1.

## Context to read first
- `CLAUDE.md`
- `.claude/features/preferences/spec.md`: *Manual setup steps*, D9, D11, D12, AT51, A9, A13
- `.claude/features/preferences/tasks/T01-verify-openai.md`: *Notes* (verified terms and any "T07 must use" values)

## Design (copied from plan.md)
Conditional stops (each one goes back to the user to decide):
- **Terms worse than spec review item 5:** stop (D9 accepted only what is described there).
- **AT51 fails** (fewer than 18/20 within 3 s with a valid, uncut response): report the latencies. Options:
  - (a) `LLM_TIMEOUT_MS = 4000`;
  - (b) model `gpt-5-nano`;
  - (c) both.

  Re-run with `--timeout-ms=4000` or `--model=gpt-5-nano` to compare.
- **Truncation:** if any response is cut off (`finish=length`) or reasoning tokens come near 500, record a higher `LLM_MAX_OUTPUT_TOKENS` for T07 (e.g. 800). Re-run with `--max-tokens=<n>` to confirm.

## Steps (user)
1. In the OpenAI dashboard, create a **dedicated project** for this app and a project API key.
2. Put the key in your **local** `.env.local` as `OPENAI_API_KEY=…`. Not in claude.ai/code environment variables and not in GitHub secrets.
3. In the organisation's and project's **data controls**, check that sharing inputs and outputs with OpenAI for training is **off**, and note the retention shown. Tell the main session if anything differs from T01's Notes.
4. Run `npm run llm:latency` locally. Paste the summary lines (no key appears in the output) to the main session.
5. If it fails, run the alternatives, e.g.:
   - `npm run llm:latency -- --timeout-ms=4000`
   - `npm run llm:latency -- --model=gpt-5-nano`

   Choose an option.
6. **Spending limit (D12):** on that project, set a budget limit, or use prepaid credit with auto-recharge off. This must happen before the key goes into Vercel Production. It can be done now.
7. Optional, not a blocker: request zero data retention (D9).

## Tests
- AT51 (manual, user): `npm run llm:latency` prints `AT51 PASS (n/20 within 3000ms)` with n ≥ 18. Record the full summary below.

## Done when
- [ ] Data controls checked; the result recorded below
- [ ] AT51 PASS recorded below, or the user's chosen option recorded (new timeout or model)
- [ ] Final values for T07 recorded below: `LLM_MODEL`, `LLM_REASONING_EFFORT`, `LLM_MAX_OUTPUT_TOKENS`, `LLM_TIMEOUT_MS`
- [ ] Spending limit set (or the user explicitly defers it to before the Vercel env var step)
- [ ] The main session commits this file: `T02: record OpenAI checks and latency results`

## Out of scope
- Putting the key in Vercel (that happens at deploy, after the PR is reviewed).
- Any code.

## Notes / blocked reason
<!-- Main session fills in:
Data controls: …
Latency summary: …
Final T07 values: LLM_MODEL=…, LLM_REASONING_EFFORT=…, LLM_MAX_OUTPUT_TOKENS=…, LLM_TIMEOUT_MS=…
Spending limit: set on <date> / deferred
-->
