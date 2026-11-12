# T14: CLAUDE.md: OpenAI exception and preferences architecture (R27)

Feature: preferences
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02 (needs T01's verified retention period). Recommended to run after T13 so it describes the final code.
Parallel group: J (any time after T02; recommended last)
Covers: AT52

## Goal
CLAUDE.md records:
- OpenAI as an approved processor for this feature only;
- where the key lives;
- the provider-side retention as a known exception to principle 5;
- the "live APIs" exception;
- the architecture and gotchas the preferences feature added.

No principle is weakened for anything else.

## Context to read first
- `CLAUDE.md` (whole file)
- `.claude/features/preferences/spec.md`: R27, D2, D9, D11, D12, AT52, *Privacy & safety review* items 1 and 5
- `.claude/features/preferences/tasks/T01-verify-openai.md` **Notes** (the verified retention period and wording, with URL), `T02-user-latency-and-controls.md` **Notes** (final model and timeout)
- `.claude/features/preferences/plan.md` (*Design summary*, *Ops & config*, *Decisions & risks* P3, P4, P9)

## Design (copied from plan.md)
Edit CLAUDE.md in place: keep its style and brevity, and add rather than rewrite.
1. **Privacy & safety principles:**
   - Principle 1: add one sentence: "Exception: the preferences free text (≤ 200 chars) is sent to OpenAI to choose catalogue cards; it's never stored or logged by us."
   - Principle 5: add "Known exception: OpenAI may keep API inputs for <period from T01> for abuse monitoring (`store: false` is always sent). Accepted for the preferences feature (spec D9). If zero data retention is granted, remove this."
   - Don't change principles 2, 3, 4 or 6.
2. **Current status:** add a line saying the preferences feature (picks → 5-card shared deck) is built on this branch, with its spec and plan in `.claude/features/preferences/`. Leave "shipped" wording to the PR merge.
3. **Out of scope** line: change "live APIs" to "live APIs (except the one OpenAI call in preferences)".
4. **Stack & architecture:** add bullets:
   - `src/lib/core/`: add `selectDeck`, `matchFreeText`, `resolveModelIds` and `PicksInputSchema` to the list of rules.
   - `src/lib/flows/`: dependency-injected orchestration (`handlePicksSubmission`, `ensureDeck`), unit-tested with fakes. Keep it free of `server-only` and db imports.
   - `src/lib/llm/`:
     - OpenAI Chat Completions via plain `fetch` + Zod, with model `<final from T02>`, a strict JSON schema of catalogue slugs, a `<timeout>` abort and no retry. Any failure falls back to word matching.
     - `interpret.ts` takes the key and `fetch` as parameters; `server.ts` (`server-only`) is the only reader of `OPENAI_API_KEY`.
   - Server Actions: add `submitPicks`.
   - Schema: `sessions.deck` is null until both participants submit picks; `picks` (one row per participant, `matched_ids` null = pending). Legacy sessions keep their 25-card deck.
   - `resolveView`: new views `picks` and `waiting_picks`.
5. **Hosted service / key** (new short subsection under Stack, or in *Conventions*):
   - "OpenAI API: approved for the preferences feature only (model `<final>`)."
   - "`OPENAI_API_KEY` is server-only: set in Vercel (Production and Preview) and your local `.env.local` only. Never in claude.ai/code environment variables, CI (`ci.yml`) or `NEXT_PUBLIC_*`. Without it, the app silently uses word matching."
   - "Spending is capped only by the OpenAI project's budget limit (set by hand). Preview deployments have the key too, so every branch preview spends from the same budget."
   - "`npm run llm:latency` re-checks latency with a real key."
6. **Next 16 gotchas / Conventions:** add these lessons:
   - "`server-only` throws outside React Server, so Vitest can't import modules that use it. Keep testable logic in `src/lib/core/`, `src/lib/flows/` or `src/lib/llm/interpret.ts` and inject dependencies."
   - "Never `console.error(err)` in preferences code: errors and responses can carry the user's text. Log only through `logEvent` (`src/lib/core/log-event.ts`), whose type allows only fixed event names."
   - "`loadSessionView` may write: it builds a missing deck once both picks exist (idempotent `where deck is null`). That's allowed in a Server Component render; cookie writes are not."
   - "Deploy order for schema plus env changes: OpenAI spending limit (before the key is in any Vercel environment, since previews spend too) → `npx supabase db push` → Vercel env var (Production and Preview) → merge."
7. **Commands:** add `npm run llm:latency`.

## Files
- Modify: `CLAUDE.md`

## Steps
1. Read T01's and T02's Notes for the exact retention period, model and timeout. If T01's Notes have no verified period, set `blocked`.
2. Make the edits above.
3. Re-read the diff against AT52 (below).

## Tests
- **AT52 (review check; list it in the PR).** Reading the CLAUDE.md diff:
  - (a) OpenAI and the model are named as approved for the preferences feature only;
  - (b) the key's location is stated (Vercel Production and Preview, local `.env.local`), with the preview-spend note, and it says never cloud env vars, CI or `NEXT_PUBLIC_*`;
  - (c) provider retention is recorded as a known exception to principle 5, with T01's verified period;
  - (d) the "live APIs" out-of-scope item excepts this one call;
  - (e) principles 2, 3, 4 and 6 are unchanged (`git diff` shows no edits to those lines).
- `npm run check` (unaffected, but required by the workflow).

## Done when
- [ ] AT52 (a)–(e) hold in `git diff CLAUDE.md`
- [ ] `npm run check` passes
- [ ] One commit on the feature branch: `T14: CLAUDE.md: OpenAI exception and preferences architecture (R27)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any code. Spec or plan status changes. Changing `.claude/settings.json` or hooks.

## Notes / blocked reason
