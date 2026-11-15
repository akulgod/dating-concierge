# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Product
A playful activity-matching web app for **any two people** (friends, couples, roommates; not dating-specific despite the repo name). The core loop is **Create → Share → Swipe → Match → Pick**:
1. Person A creates a session and shares a link.
2. Person B opens it, with no account or install.
3. Both swipe the same deck of activities on their own.
4. Once both have finished, they see what they both liked.

The abstraction is **activities**, not restaurants: food & drink, movies, bowling, arcades, events, sports, attractions…

It should feel playful, fast, simple, social, low-friction and visually engaging, never like a form or a recommendation-engine config screen. It's a real product built in small increments: prefer simple architecture, clear abstractions and working functionality. Avoid microservices, complex infra, fancy ranking, heavy auth and premature optimisation.

**Working with the user:** one task at a time. Inspect, recommend, and wait for a go-ahead before building anything major. Don't build features ahead of need. Explain tradeoffs briefly and let the user decide when a choice affects the product. Point out ambiguity and unnecessary complexity. **Ask questions one at a time, each with 2–4 options (recommended first)**, never a long list of questions at once; the user dislikes answering big batches.

## Roles
- **Creator:** starts a session.
- **Guest:** the one person who joins via the link.
- **Visitor:** anyone else with a link; they see only join, full, expired or not-found screens.

There are no accounts. A participant is a random token in an httpOnly cookie, and the database stores only its hash.

## Privacy & safety principles
1. **No personal data.** No names, email, phone, location or accounts unless a spec explicitly justifies it. Exception: the preferences free text (≤ 200 chars) is sent to OpenAI to choose catalogue cards; it's never logged by us, and stored by us only under the llm-call-log exception below.
   - Exception (llm-call-log, prototype): when `LLM_CALL_LOG=on`, the preferences free text and OpenAI's raw response are stored in `llm_calls` together with a SHA-256 hash of the session id, and deleted after 30 days. Remove with the feature.
2. **Nobody sees the other person's individual swipes.** Only the overlap is shown (matches), plus unattributed near-misses when there's no match. That's what lets people say "no" without pressure.
3. **Results only after both finish.** Two exceptions: (a) when you like a card the other person has already liked, you're told it's a match for that card at that moment (live-match spec); (b) if both finish their own deck with no match, each then swipes the other's remaining cards, which tells both there was no match yet (async-swipe spec). Nothing else is shown before both finish, and the person who liked first sees nothing until results.
4. **Links are unguessable and a session has exactly 2 people.**
5. **Short retention.** Sessions expire after 7 days and are then deleted.
   - Known exception (preferences, spec D9/D9a): free text sent to OpenAI may be kept by OpenAI beyond our 7 days. OpenAI's API data docs say abuse-monitoring logs are "retained for up to 30 days, unless longer retention is required by law, or is reasonably necessary to protect our services or any third party from harm." (https://developers.openai.com/api/docs/guides/your-data, checked 2026-11-12). Every request sends `store: false`. If zero data retention is granted, remove this exception.
   - Known exception (llm-call-log, prototype): `llm_calls` rows live up to 30 days from creation, independent of the 7-day session expiry and of session deletion. The daily `db:cleanup` purges them via `purge_old_llm_calls()`.
6. **Server-only data access.** RLS denies everything, and the browser never talks to Supabase.
7. **Analytics is cookieless and URL-masked.** Vercel Web Analytics (`@vercel/analytics`, mounted in `src/app/analytics.tsx`) is the only third-party script. Session links are capability URLs, so `beforeSend` rewrites `/s/<code>` to `/s/[code]` via `maskAnalyticsUrl` before anything leaves the browser. Don't add custom events or props that carry codes or swipe data. It must be enabled in the Vercel dashboard and only reports in production.

## Current status
Milestone 1 (**core-loop**) is shipped and live at https://dating-concierge-psi.vercel.app/ (Vercel Hobby + Supabase Free; Vercel auto-deploys on push to `main`). Its spec and plan are in `.claude/features/core-loop/`. It's a fixed deck of 25 hand-curated activities, with a reveal after both finish, near-misses and "Swipe again" on zero matches, and polling instead of realtime.

A daily GitHub Actions workflow (`.github/workflows/cleanup.yml`, repo secrets `SUPABASE_URL` and `SUPABASE_SECRET_KEY`) runs `db:cleanup` on the hosted database. Schema changes don't deploy with Vercel: run `npx supabase db push` against the hosted project first.

The preferences feature (picks → 5-card shared deck) is shipped; its spec and plan are in `.claude/features/preferences/`.

The design-system restyle ("Swipe it out": tokens, dark theme, Bricolage Grotesque) is shipped (merged); its spec and plan are in `.claude/features/design-system/`.

The live match ("It's a match!" pop-up for whoever likes a card second, as the reply to their own swipe; no polling or storage) is shipped; its spec and plan are in `.claude/features/live-match/`.

Async swipe (per-person decks, an automatic swap round on zero matches, results whenever the second person finishes, a share nudge) is built on this branch; its spec and plan are in `.claude/features/async-swipe/`.

The LLM call log (`LLM_CALL_LOG=on` stores free text and OpenAI responses in `llm_calls` for 30 days) is a prototype tool, to be removed once the owner has judged the model's accuracy; its spec and plan are in `.claude/features/llm-call-log/`.

Later candidates: a celebratory results reveal (live-match D3), real activities by location (places, movies, events), deck/category choice, "pick one for us".

Out of scope until a spec says otherwise: accounts, >2 people, chat, notifications, booking, live APIs (except the one OpenAI call in preferences), location.

## Stack & architecture
- **Next.js 16** (App Router, TypeScript, Tailwind) on Vercel, with **Supabase Postgres** (no Supabase Auth). Next.js 16 is newer than your training data: read `node_modules/next/dist/docs/` before using an API you're unsure of.
- **`src/lib/core/`**: pure functions holding all the product rules. They're unit-tested with Vitest and need no database:
  - `resolveView`: decides what a link shows. It's the security boundary.
  - `computeResults`: matches and near-misses.
  - `nextCardIndex`, `checkSwipe`, `generateCode`.
  - `selectDeck(catalogue, interest, seed)` (one person's deck, seeded by participant id), `matchFreeText`, `resolveModelIds`, `PicksInputSchema`.
  - `rounds.ts` (`round2Cards`, `hasRound1Match`, `unionDecks`, `isLastFinisher`), `deriveSessionState` / `needsLikes` (`session-state.ts`: the pure part of `loadSessionView`), `nudgeText`;
  - `isLiveMatch` (match only when both saved answers are likes and the other's was saved strictly first) and the client `match-queue` reducer.

  Put new rules here, not in components or actions.
- **`src/lib/db/`**: a thin data layer that uses the Supabase secret key from a `server-only` module.
- **Server Actions** (`createSession`, `joinSession`, `recordSwipe`) resolve the caller's participant from the cookie, call the core functions, then read or write through `src/lib/db/`. `submitPicks` records a participant's picks. `recordSwipe` delegates to `handleSwipe` (`src/lib/flows/record-swipe.ts`) and its reply carries `match`.
- **`src/lib/flows/`**: dependency-injected orchestration (`handlePicksSubmission`, `buildParticipantDeck`, `handleSwipe` (checks the caller's current-round cards), `saveWithRetry`), unit-tested with fakes. Keep it free of `server-only` and db imports.
- **`src/lib/llm/`**: OpenAI Chat Completions via plain `fetch` + Zod, with model `gpt-6-luna` at reasoning effort `none`, a strict JSON schema of catalogue slugs, a `3 s` abort and no retry. Any failure falls back to word matching.
  - The model id and effort are one constant, `LLM_MODEL` in `src/lib/llm/interpret.ts`. If OpenAI deprecates the model (check https://developers.openai.com/api/docs/deprecations), change it there and the defaults in `scripts/llm-latency-check.mjs`, then re-run `npm run llm:latency` (AT51). A different model needs the user's OK.
  - `interpret.ts` takes the key and `fetch` as parameters; `server.ts` (`server-only`) is the only reader of `OPENAI_API_KEY`.
  - `interpretFreeText` also takes an optional injected `record` (like `fetch`), called once per real attempt (never for `no_key`) with the request object, raw response, latency, model and outcome. `server.ts` is the only reader of `LLM_CALL_LOG` and the only place that wires the DB writer: `llmCallRecorder` (`src/lib/flows/llm-call-log.ts`) scheduled with `after()` from `next/server`, writing through `insertLlmCall` (`src/lib/db/llm-calls.ts`). The request body and `store: false` are identical with logging on or off.
- **One route** `/s/[code]` renders whichever view `resolveView` returns. `/` is the landing page.
- **Schema:** `activities`, `sessions`, `participants` (`unique(session_id, role)`), `swipes`, `picks`. RLS is on with no policies and no grants for `anon`/`authenticated`. `sessions.deck` non-null marks a legacy shared-deck session (both participants' decks are that deck, so round 2 is always empty). New sessions keep it null; each participant's deck is `picks.deck` (set once, ≤ 5 ids), built from their own picks on submit. `picks` has one row per participant (`matched_ids` null = pending). `participants.finished_at` = round 1 finished, `round2_finished_at` = round 2 finished (an empty round 2 counts as finished). `llm_calls` (llm-call-log prototype: request/response/outcome/latency/session hash; no FKs; 30-day purge function `purge_old_llm_calls()`).
- **`resolveView`** views `picks` and `waiting_picks`: `waiting_picks` means the caller's own deck isn't built yet ("Getting your cards ready…"); `waiting` is the done screen in both rounds; round 2 is `swipe` with `round = 2`. Fails closed to `waiting` when both finished round 1 but likes weren't loaded.
- **OpenAI API:** approved for the preferences feature only (model `gpt-6-luna`, constant `LLM_MODEL` in `src/lib/llm/interpret.ts`).
  - `OPENAI_API_KEY` is server-only: set in Vercel (Production and Preview) and your local `.env.local` only. Never in claude.ai/code environment variables, CI (`ci.yml`) or `NEXT_PUBLIC_*`. Without it, the app silently uses word matching.
  - Spending is capped only by the OpenAI project's budget limit (set by hand). Preview deployments have the key too, so every branch preview spends from the same budget. Quota and billing errors are HTTP 429s and fall back to word matching.
  - `npm run llm:latency` re-checks latency and prints sample answers with a real key (AT51).
  - `LLM_CALL_LOG` (llm-call-log prototype) is server-only and logs only when exactly `on`. Never in CI (`ci.yml`), claude.ai/code environment variables or `NEXT_PUBLIC_*`; off in Preview (it shares the hosted database); on in Production only while the owner reviews accuracy. The owner's SQL (review query, find/delete one session's rows, wipe, removal) is in `.claude/features/llm-call-log/plan.md`.

## Design system ("Swipe it out")
- **Source of truth:** the snapshot in `.claude/features/design-system/reference/` (`brand-book.md`, `tokens.json`, `components/*.md`).
  - If it disagrees with the live claude.ai artifact, the committed snapshot wins for builds (spec A1).
  - Design changes arrive as a refreshed snapshot, committed in the PR that uses it.
  - `components/bundle.css` / `bundle.js` are a reference implementation: port them, never import or load them, because they pull Google Fonts and React from third parties.
- **Tokens only:** every colour and shadow comes from a token in `src/app/globals.css`. Light values are in `@theme static`, and dark values in `@media (prefers-color-scheme: dark) { :root { … } }`.
  - Use `bg-surface` / `-raised` / `-sunken`, `text-ink`, `text-ink-muted`, `text-danger`, `from-brand to-brand-end`, `rounded-card`, `text-title` and the like.
  - Never use Tailwind palette colours, `white`/`black` (except `on-brand`), hex/rgb/oklch literals in components, opacity-faded text (`text-ink/70`) or `dark:` variants.
  - Tailwind's default colour, radius and shadow scales are reset, so such classes produce no CSS.
  - `src/app/design-tokens.test.ts` checks parity with `tokens.json`, and `src/app/design-system-scan.test.ts` scans `src/app/`.
  - To change a token, refresh the snapshot first, then `globals.css`.
- **Shadows** sit outside `@theme`, because Tailwind bakes `@theme` shadows into the utility, which breaks dark mode. Use `shadow-(--shadow-card)` and `shadow-(--shadow-button)`.
- **Font:** Bricolage Grotesque via `next/font/google` in `src/app/layout.tsx`, with the `opsz` axis. It's self-hosted at build time, so the browser never requests it from Google. Geist was removed. Never add a font `<link>` or `@import`.
- **Theme:** follows the system `prefers-color-scheme`, with no toggle. `html` sets `color-scheme: light dark` and the `surface` background, so the first paint and overscroll match.
- **Focus:** one global `:focus-visible` rule draws the 3px `focus` ring with a 2px offset. Don't add per-component focus classes or `outline-none`.
- **Components** (ported from the snapshot; no `className` prop; the caller owns every string), all under `src/app/s/[code]/views/`:
  - `ui.tsx`: `PrimaryButton`, `PrimaryLink`, `SecondaryButton`, `ScreenHeader`;
  - `activity-card.tsx`: `ActivityCard`, `Chip`, `categoryArt`;
  - `action-button.tsx`, `pick-tile.tsx`, `text-field.tsx`;
  - `share-controls.tsx` (the LinkBox);
  - `nudge-button.tsx` (`NudgeButton`: Web Share, falling back to clipboard; logs nothing);
  - the result rows in `results.tsx`.
  - `picks-copy.test.ts` reads `picks-form.tsx`, so picks strings stay in that file.

## Next 16 gotchas
- **`cacheComponents: true`**: reading `cookies()` or `params` outside `<Suspense>` is a build error. `/s/[code]/page.tsx` is a static shell, and an async component inside `<Suspense>` does the cookie, DB and `resolveView` work at request time.
- **Never `'use cache'` or `'use cache: private'` on per-person views.** Private caching keeps a result in the browser for about 5 minutes, which would show stale views. `next.config.ts` sets `Cache-Control: private, no-store` on `/s/:code` explicitly, on top of Next's default for request-time routes.
- **The participant cookie `p_<sessionId>` has path `/s/<code>`.** Any Server Action that must know the caller has to be posted from that page (forms on `/s/[code]` do this), or the cookie isn't sent. Codes are case-sensitive, and so are cookie paths.
- **`"use server"` files may only export async functions.** Put Zod schemas and shared types in a separate module (e.g. `src/lib/core/swipe-input.ts`).
- **Guard rapid client input with refs, not state.** Two taps or key presses can land before a re-render. `SwipeDeck` uses `indexRef` and `busy` so one card can't be recorded twice and the next skipped.
- **Cookies can only be set in Server Actions or Route Handlers**, never while a Server Component renders. Call `redirect()` outside try/catch, because it works by throwing.
- **`server-only` throws outside React Server**, so Vitest can't import modules that use it. Keep testable logic in `src/lib/core/`, `src/lib/flows/` or `src/lib/llm/interpret.ts` and inject dependencies.
- **Never `console.error(err)` in preferences code:** errors and responses can carry the user's text. Log only through `logEvent` (`src/lib/core/log-event.ts`), whose type allows only fixed event names. `llm_log_failed` is the fixed `logEvent` name for a dropped call-log write. The `llm_calls` table is the only place free text may land (never server logs, error messages or analytics), and the session hash (`sessionIdHash`) is never logged, thrown or sent to a client. The scheduled log write must never reject: Next logs rejected `after()` callbacks, and Postgres errors quote the failing row.
- **Live match reads one card of the other person.** Only `handleSwipe` may read the other participant's swipe, for the one activity in the request, only for a like and only in the `swipe` view, for a card in the caller's current round; it never logs. Pass replies must stay identical whatever the other did (live-match R4).
- **`loadSessionView` may write:** it builds the **caller's** missing deck (picks submitted, no `picks.deck`) idempotently (`where deck is null`). That's allowed in a Server Component render; cookie writes are not.
- **The other person's likes are read only when both have finished round 1** (`needsLikes` in `src/lib/core/session-state.ts`); never load them anywhere else.
- **Deploy order for schema plus env changes:** OpenAI spending limit (before the key is in any Vercel environment, since previews spend too) → `npx supabase db push` → Vercel env var (Production and Preview) → merge. For llm-call-log: `npx supabase db push` (creates `llm_calls` and `purge_old_llm_calls`) before merging, because the daily cleanup from `main` calls the function, and before setting `LLM_CALL_LOG=on` in Vercel Production.
- **Page and actions share one gate:** `loadSessionView(code)` in `src/lib/session-view.ts` loads state and calls `resolveView`. Server Actions call it and act only on the view it returns, rather than trusting the client.
- **Views live in `src/app/s/[code]/views/<view>.tsx`.** Build a screen in its own file; `page.tsx` only switches on the view, so tasks rarely conflict there.
- **The view streams in after the first HTML.** curl and Playwright initially see the `Loading…` fallback, so wait for the real content before asserting.
- **Navigated-away pages stay in the DOM.** Next hides them with React `<Activity>` (`display: none`) instead of unmounting them, so after a client navigation there can be two `<main>` elements. In Playwright, use `locator('main:visible')`. Effects that should stop when a page is hidden need a cleanup (see `docs/01-app/02-guides/preserving-ui-state.md`); this matters for the waiting view's polling.
- Manual testing without the UI: insert a session and creator with psql (`token_hash = encode(sha256(convert_to('<43-char token>','UTF8')),'hex')`) and set the cookie `p_<sessionId>=<token>` in the browser.

## Commands
Node 26 (`.nvmrc`).
- `npm run dev` (http://localhost:3000) / `npm run build`
- `npm run check`: lint (`eslint`) + typecheck (`next typegen && tsc --noEmit`)
- `npm test`: Vitest, files matching `src/**/*.test.ts`. Run a single file with `npx vitest run src/lib/core/view.test.ts`, or a single test with `-t "<name>"`. Use `npm run test:watch` while iterating.

Database (local Supabase, needs Docker). This project uses ports **553xx** (API `127.0.0.1:55321`, DB `55322`) so it can run alongside other local Supabase projects on the default 543xx ports.
- `npx supabase start`, then copy `API_URL` and `SECRET_KEY` from `npx supabase status -o env` into `.env.local` (see `.env.example`).
- `npx supabase migration up` applies new migrations. `npm run db:test` (`supabase test db`) runs the pgTAP tests in `supabase/tests/`.
- `npm run db:types` regenerates `src/lib/database.types.ts`. Run it after any schema change and commit the result; CI fails if it's stale.
- Never run `npx supabase db reset` against someone's local data without asking.
- `npm run db:cleanup` (deletes sessions expired for over a day, and `llm_calls` rows older than 30 days).
- `npm run llm:latency` (needs `OPENAI_API_KEY` locally; checks latency and prints sample answers).

## Conventions
- New migrations with `npx supabase migration new <name>`; never edit an applied migration. Every table gets RLS and a pgTAP test in `supabase/tests/`. Tests scope counts to their own fixture ids.
- Default privileges for `anon`/`authenticated` are revoked (migration `harden_default_privileges`), so new tables and functions are unreachable from the browser unless a migration grants access, which milestone 1 never does.
- The activity catalogue is seeded by migration, not `seed.sql`, so hosted databases get it too. Change it with a new migration, and retire rows with `active = false` rather than deleting them: session decks reference activity ids.
- `import 'server-only'` in anything that touches the secret key. Validate Server Action input with Zod.
- Avoid central files that every task edits (registries, giant constants); parallel sessions should rarely conflict.
- No new dependencies, env vars or hosted services without the user's OK.

## Cloud sessions (most AI work runs here)
Many Claude sessions run in parallel in the cloud (claude.ai/code): a fresh Ubuntu VM per session, cloned from GitHub, with `CLAUDE_CODE_REMOTE=true`. The setup below is ported from the user's Vouch project, where it's proven to work.
- **Everything a session needs must be in the repo.** That means this file plus `.claude/features/`. Local Claude memory and untracked files don't reach cloud VMs, so record decisions here or in specs.
- **Setup:**
  - `scripts/cloud-setup.sh` is the environment's setup script. It installs Node from `.nvmrc`, because the VM ships Node 20–22. If you change it, the user re-pastes it at claude.ai/code.
  - The SessionStart hook `scripts/cloud-session-start.sh` puts that Node on PATH, runs `npm ci` when the lockfile changes, and writes a placeholder `.env.local`. It does nothing locally.
  - **Node on PATH:** your Bash commands get Node 26 through the hook. Hooks themselves don't: `/opt/node22/bin` comes before `/usr/local/bin`, so the hooks run on Node 22, which is fine for them. A session started from a branch without the hook needs `bash scripts/cloud-session-start.sh` once, then `export PATH=/opt/node26/bin:$PATH` before each command.
- **Database:** each VM starts with an empty database. Run `scripts/cloud-supabase.sh --db-only` for pgTAP and `db:types`, or `scripts/cloud-supabase.sh` for dev-server work. It starts dockerd and local Supabase, with local-only keys. The first start takes ~2 min.
- **Secrets:** never put hosted Supabase keys in the cloud environment's variables, and don't set `NEXT_PUBLIC_*` there (process env overrides `.env.local`).
- **GitHub:** the proxy blocks GraphQL, so `gh pr …` fails. Use `gh api` REST; the `/ship` skill has the exact commands. `gh auth status` may report the token as invalid; ignore it, REST still works.
- **Parallelism:** separate cloud sessions only for independent tasks or features, never two writers on one branch. Push a branch before starting a session from it.
- **UI checks:** a cloud session can't show the app to the user. List UI checks as manual in the PR, for the user to verify locally.

## Workflow (every change)
1. **Branch.** Never work on `main`. `git switch -c <type>/<short-name>` (`feat/`, `fix/`, `chore/`). One feature per branch/PR. **Always name the branch properly**: `<type>/<feature-slug>` matching the spec slug (e.g. `feat/live-match`), never a generated name like `claude/brave-cori-aou8ep`. If a session starts on a generated name, switch to a proper one before pushing the first commit.
2. **Spec (new features).** Hand the request to the `product-manager` agent. It writes `.claude/features/<slug>/spec.md`: requirements `R#`, acceptance tests `AT#`, privacy & safety review, open questions. Put its open questions to the user, have it revise, and repeat until the user explicitly approves; only then set `Status: approved`. No code before an approved spec. Bug fixes and chores skip this step. *(Milestone 1 used a light version: the main session wrote spec and plan directly.)*
3. **Plan & break down.** For a spec'd feature, hand the slug to the `senior-developer` agent. It writes `plan.md` and `tasks/T##-*.md`: atomic, self-contained tasks, each with a `Model:` (`sonnet` by default, `opus` only where judgment is still needed). Put its questions to the user; on explicit approval set the plan and spec to `building`. No code before an approved plan.
4. **Build with tests.** The main session orchestrates. For each task in dependency order, spawn the `implementer` agent with the task file and `model` from its `Model:` line. Check that it produced one commit `T##: title`, task `Status: done`, and a green `npm run check`. Run tasks one at a time per checkout; tasks in the same parallel group may run concurrently only in separate worktrees or cloud sessions. A `blocked` task goes back to the `senior-developer`. Every `AT#` becomes an automated test or a manual check listed in the PR. If the spec turns out wrong, stop and send it back.
5. **Gates before PR:** `npm run check`, `npm test`, `npm run build`, and `npx supabase test db` if `supabase/` changed. Run `/code-review` and `/security-review` on the diff.
6. **PR, don't merge.** Every finished change gets a PR; never leave work only on a pushed branch. Push the branch, open a PR with `.github/pull_request_template.md` (REST in cloud), link the spec, map each `AT#` to its test, and tick only what you verified. The user reviews and merges. The `/ship` skill runs steps 5–6.
7. **Learn.** When something bites, add it to this file in the same PR.

**Guardrails** (`.claude/settings.json`):
- The `guard-git` hook blocks commits and merges on `main`, pushes to `main`, force pushes, `--no-verify`, `gh pr merge`, and `gh api` merge, auto-merge and ref routes.
- A Stop hook runs lint and typecheck when code is uncommitted.
- `.env` and `.env.local` can't be read or edited.

**CI** (`.github/workflows/ci.yml`) runs lint, typecheck, `npm test` and build on every PR. Once `supabase/` exists, it also runs pgTAP and a stale-types check on PRs that touch the database.

If a hook blocks you, fix the cause; don't work around it.
