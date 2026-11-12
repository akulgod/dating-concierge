# Core loop: implementation plan

Spec: ./spec.md (must be `Status: approved`)
Status: building <!-- draft → approved (user only) → building → done -->

Light process for milestone 1: this plan's task list replaces separate `tasks/T##-*.md` files. Each task below is one branch-sized commit (or a few), built with its tests.

## Design summary
One Next.js 16 app (App Router, TypeScript, Tailwind) on Vercel, with one Supabase Postgres database. There's no Supabase Auth and no client-side database access. The browser only talks to our server, through Server Components and Server Actions. The server uses the Supabase secret key from a `server-only` module. RLS is enabled on every table with no policies, so `anon` and `authenticated` can do nothing. A participant is a random token in an httpOnly cookie, and the database stores only its SHA-256 hash. All rules (who sees what, when the session is finished, what counts as a match) live in **pure TypeScript functions in `src/lib/core/`**, unit-tested with Vitest and no database. The database layer (`src/lib/db/`) is thin. The waiting screen polls with `router.refresh()` every 3 s; there's no realtime connection.

The codebase is built to support many parallel Claude cloud sessions; see *Cloud & parallel sessions* below.

## Data model
```
activities  (id uuid pk, slug text unique, title text, category text, emoji text,
             blurb text check (char_length(blurb) <= 80), position int, active bool default true)
sessions    (id uuid pk, code text unique check (code ~ '^[A-Za-z0-9]{10,}$'),
             deck uuid[] not null,               -- activity ids, snapshotted at creation (R7)
             created_at timestamptz default now(),
             expires_at timestamptz not null)    -- created_at + 7 days (R16)
participants(id uuid pk, session_id uuid fk → sessions on delete cascade,
             role text check (role in ('creator','guest')),
             token_hash text unique not null,
             finished_at timestamptz null,
             unique (session_id, role))          -- at most 2 per session (R5)
swipes      (participant_id uuid fk → participants on delete cascade,
             activity_id uuid fk → activities,
             liked bool not null, created_at timestamptz default now(),
             primary key (participant_id, activity_id))
```
Activities are seeded from a migration (about 25 rows, A1). `unique (session_id, role)` makes the guest claim race-safe: the second concurrent join hits a constraint violation and gets "full".

## Access control
| Resource | anon | authenticated | service (server) | enforced by |
|----------|------|---------------|------------------|-------------|
| all 4 tables | none | none | full | RLS on, no policies, no grants, so only the secret key bypasses |

Privileged writes and finish checks run in Server Actions after the server resolves the caller's participant from the cookie: `token → sha256 → participants.token_hash`, scoped to that session.

## Core logic (`src/lib/core/`, pure, unit-tested)
- `generateCode(): string`: 12 chars, base62, using `crypto.getRandomValues` with rejection sampling (R3).
- `resolveView(input) → 'not_found' | 'expired' | 'join' | 'full' | 'share' | 'swipe' | 'waiting' | 'results'`. The input is the session, its participants, the caller's participant (or none), the caller's swipe count and the current time. This is the single place that decides what a link shows (R4–R6, R11, R12, R16, R17).
- `nextCardIndex(deck, swipes)`: the first deck item without a swipe (R6, R9).
- **"Finished" is `participants.finished_at` alone**, for both people, so they always agree on waiting vs results (T04 review). `recordSwipe` (T06) must set `finished_at` once every deck card is swiped, and must be idempotent, so retrying the last swipe repairs a missed write. Until then, the swipe view gets `cardIndex === deck.length`: T06 should handle it, for example with a finish call instead of a card.
- `checkSwipe(participant, deck, activityId) → ok | 'finished' | 'not_in_deck'`: the guard `recordSwipe` uses (R10, AT11).
- `computeResults(deck, swipesA, swipesB) → { matches, nearMisses }`: both in deck order. Near-misses are filled only when there are no matches and carry no information about who liked them (R13, R14).

## Server logic
| Action / route | Input (Zod) | Effect | Errors |
|---|---|---|---|
| `createSession()` (landing, "Swipe again") | none | insert session (code, deck snapshot, expiry) + creator participant; set cookie `p_<sessionId>`; redirect `/s/<code>` | DB error → error state |
| `joinSession(code)` | code | if `resolveView` = `join`: insert guest, set cookie, redirect `/s/<code>` | unique violation → "full" |
| `recordSwipe(code, activityId, liked)` | code, uuid, bool | upsert swipe if caller is a participant, not finished, activity ∈ deck; if all cards swiped, set `finished_at` | not participant / finished (AT11) / not in deck → reject |
| `GET /s/[code]` (Server Component) | code | load state, `resolveView`, render that screen | — |

The cookie is httpOnly, `SameSite=Lax`, `Secure` in production, path `/s/<code>` (so it is only sent to its own session link; changed after the T04 review), max-age 7 days.

## UI
Mobile-first, one route `/s/[code]` that renders one of the views, plus the landing page `/`.
- **Swipe deck:** a client component with a pointer-event drag (no gesture library unless it's needed) and like/pass buttons. Optimistic: show the next card right away, retry the server action if it fails.
- **Waiting:** shows the share link if no guest has joined yet. Polls with `router.refresh()` every 3 s.
- **Results:** a match list, or the "No perfect match" view with near-misses, plus "Swipe again".
- **Cards:** an emoji on a category colour gradient (open question 3 in the spec).

## Privacy enforcement
- No personal data fields exist in the schema.
- Per-person swipes are never sent to the browser. Results only expose `computeResults` output, and only once `resolveView` says `results`.
- Database access happens only on the server: RLS denies all, and nothing on the client calls Supabase.
- Expired-session cleanup: `delete from sessions where expires_at < now() - interval '1 day'`. It cascades to participants and swipes. For milestone 1 it runs from a script (`npm run db:cleanup`); a scheduled job comes later (A3).

## Cloud & parallel sessions
Most development will run in Claude cloud sessions (claude.ai/code): a fresh Ubuntu VM per session, cloned from GitHub, with `CLAUDE_CODE_REMOTE=true`. Ported from the working Vouch setup:
- **`scripts/cloud-setup.sh`:** the environment's setup script. It installs the Node version from `.nvmrc` (the VM ships Node 20–22). The user pastes it into the cloud environment's settings.
- **`scripts/cloud-session-start.sh`:** a SessionStart hook in `.claude/settings.json`. It puts Node on PATH, runs `npm ci` only when the lockfile changes, and writes a placeholder `.env.local`. It does nothing on a local machine.
- **`scripts/cloud-supabase.sh [--db-only]`:** starts dockerd plus a trimmed local Supabase stack in the VM and points `.env.local` at it using the CLI's local-only keys. It's cloud-only.
- **No hosted secrets in cloud environments.** Every session uses its own throwaway local database; migrations and seed data rebuild everything.
- **Everything a session needs is in the repo:** `CLAUDE.md`, specs and plans. Local Claude memory doesn't reach cloud VMs.
- **Guardrails:** a `guard-git` PreToolUse hook (no commits or pushes to `main`, no force push, no `--no-verify`, no merges), and a Stop hook that runs lint and typecheck when there's uncommitted code. `.env*` reads and edits are denied.
- **CI** (`.github/workflows/ci.yml`) is the shared source of truth: lint, typecheck, unit tests and build on every PR, plus pgTAP and a stale-types check when `supabase/` changes.
- **Merge-friendly layout:** timestamped migrations (Supabase CLI), one module per concern, no central registry files that every task edits. Pure logic in `src/lib/core/` keeps most tests DB-free and fast.
- **GitHub in cloud:** `gh pr` (GraphQL) is blocked by the proxy, so open PRs with `gh api` REST.

## Ops & config
- **New dependencies:** `next`, `react`, `tailwindcss`, `@supabase/supabase-js`, `zod`, `server-only`; dev: `supabase` (CLI), `vitest`, ESLint and TypeScript defaults from `create-next-app`.
- **Env vars** (`.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` (server only), `NEXT_PUBLIC_SITE_URL`. There's no publishable key, because the client never talks to Supabase.
- **User steps:**
  - paste `scripts/cloud-setup.sh` into the claude.ai/code environment;
  - local Docker for `npx supabase start`;
  - later, create a hosted Supabase project and a Vercel project (T08).

## Decisions & risks
- **D1:** Server-only data access instead of RLS policies per participant, because there's no Supabase Auth to hang policies on and it keeps the rules in one tested place (`resolveView`).
- **D2:** Deck snapshot stored as `uuid[]` on the session rather than a join table. It's simpler, and the deck is small and immutable.
- **D3:** Polling instead of Supabase Realtime. 3 s is well within R11's 5 s; Realtime can come with live matches later.
- **D4:** No gesture or animation library at first. Add one only if hand-rolled pointer events feel bad on real phones.
- **Risk:** Hand-rolled swiping may feel clunky. It's caught in T05 testing on a real phone.

## Acceptance test mapping
| AT | Task | Test type | Location / manual steps |
|----|------|-----------|-------------------------|
| AT1, AT2 | T05 | manual (landing → share screen; copy/share on a phone) | — |
| AT3 | T03 | unit | `src/lib/core/code.test.ts` |
| AT4, AT5, AT7 | T04 | unit (`resolveView`) + manual with 3 browsers | `src/lib/core/view.test.ts` |
| AT6, AT10 | T06 | unit (`nextCardIndex`) + manual reload | `src/lib/core/deck.test.ts` |
| AT8 | T03 | pgTAP | `supabase/tests/sessions.test.sql` |
| AT9 | T06 | manual (swipe + buttons, phone + desktop) | — |
| AT11 | T06 | unit (swipe guard) | `src/lib/core/swipe.test.ts` |
| AT12, AT13 | T07 | manual with two browsers | — |
| AT14 | T04 | unit (`resolveView`) | `view.test.ts` |
| AT15–AT17 | T07 | unit | `src/lib/core/results.test.ts` |
| AT18 | T07 | manual | — |
| AT19, AT20 | T04 | unit (`resolveView` boundaries) | `view.test.ts` |
| AT21 | all | review | schema has no PII columns |
| RLS deny-all | T03 | pgTAP | `supabase/tests/rls.test.sql` |

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Scaffold Next.js 16 + TS + Tailwind + Vitest, scripts (`check`, `test`, `build`), `.nvmrc` | sonnet | none | A | done |
| T02 | Cloud tooling + CI + guardrails (port the Vouch scripts, hooks, `settings.json`, `ci.yml`) | sonnet | T01 | B | done |
| T03 | Supabase init: schema + RLS deny-all + seed 25 activities + pgTAP + `db:types`; `generateCode` | sonnet | T01 | B | done |
| T04 | `resolveView` + `/s/[code]` routing: join, full, expired, not found; cookie participant | opus | T03 | C | done |
| T05 | Landing + `createSession` + share screen (copy / native share) | sonnet | T04 | D | done |
| T06 | Swipe deck UI + `recordSwipe` + finish | sonnet | T04 | D | done |
| T07 | Waiting (polling) + results (matches / near-misses / swipe again) + `db:cleanup` | sonnet | T05, T06 | E | done |
| T08 | Deploy: hosted Supabase + Vercel, two-phone smoke test | sonnet (with user) | T07 | F | done |

T02 and T03 can run in parallel in separate sessions. They touch different files, except `package.json` scripts, which is a trivial merge. T05 and T06 can also run in parallel.
T04 is `opus` because `resolveView` is the security boundary: it decides who sees what.

## Questions for the user
None open. Resolved 2026-11-12 (user approved the recommendations):
1. Cloud testing: **local Supabase per cloud VM** via `scripts/cloud-supabase.sh` (no shared hosted dev DB).
2. E2E: **manual two-browser checks** for milestone 1; Playwright later.
3. Spec questions: 25 cards, 7-day expiry, emoji cards.
