# T19: CLAUDE.md, earlier-spec history and AT51 record

Feature: real-places
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T18 (all code tasks done); the user's AT51 run (plan M8) results, if available
Parallel group: K (last)
Covers: AT50, AT51 (record), AT49 (review); R42

## Goal
CLAUDE.md describes real places as built: the new principle-1, 5 and 6 text (including the accepted terms breaches, the launch blocker and the public-launch rule), scope, the OpenAI and Google bullets, architecture and design-system notes. The four earlier specs get a dated history line. This feature's spec records the AT51 outcome. No code changes.

## Context to read first
- `CLAUDE.md` (all of it: keep its style, short bullets, no duplication)
- `.claude/features/real-places/spec.md` → *CLAUDE.md changes* (items 1–8, **apply as written**), *Accepted terms breaches and risks*, *Launch blockers*, D24–D28, R42
- `.claude/features/real-places/plan.md` (as built: module names, routes, deploy order, log names, decisions P14–P20)
- `.claude/features/real-places/tasks/T01-verify-google-terms.md` → *Notes* (item 5 wording, URL and date) and `T01b-verify-details-avatars-logo.md` → *Notes* (quota names, logo source)
- Every task file's *Notes* (deviations to reflect)
- `.claude/features/preferences/spec.md`, `.claude/features/async-swipe/spec.md`, `.claude/features/live-match/spec.md`, `.claude/features/llm-call-log/spec.md` (their `## History` sections)

## Design (from the spec's *CLAUDE.md changes*, adjusted to what was built)
1. **Principle 1:** add the two exceptions (a) real-places area and (b) real-places free text and query, verbatim from the spec.
2. **Principle 5:** add, verbatim, T01's Google retention exception (ToS §4.4(a), URL, checked 2026-11-16); then "Google place content is never stored: only pool place IDs (with our kind and position) and the area's place ID and bounds, with bounds never older than 30 days (Maps Service Specific Terms 14.3; `erase_old_area_bounds` at 29 days, Swipe again copies bounds only when ≤ 20 days old). Details are fetched fresh on every view."; then the **open breaches** note verbatim from the spec (no Terms/Privacy page or location notice = **launch blocker**; query to Google; OpenAI ranking; proxied photos and avatars; consequence: key suspension → curated sessions and couldn't-load cards). Add D28: "Public launch = sharing beyond the owner's personal testers; until the launch blockers are fixed the feature may merge and run in production but not be announced or shared publicly."
3. **Principle 6:** "The browser never talks to Google: details, photos and avatars are fetched by the server, the Google Maps logo is self-hosted, and Google links send no referrer."
4. **Out of scope:** "location" → "location beyond the typed area (real-places)"; "live APIs" excepts Google Places (real-places) as well as OpenAI.
5. **OpenAI API:** approved for preferences (in places sessions the per-person call also returns a search query, R43; the schema's `query` has no `maxLength`, strict mode rejects it) and for real-places ranking (Google search results held in memory and both people's stored raw free text; never logged by llm-call-log). Under `src/lib/llm/`: the places variant (`matchPlacesInterests`), the unchanged non-places request (fixture test), `rank.ts` using the shared `chatAttempt`.
6. **New Google Places bullet:**
   - server-only `GOOGLE_PLACES_API_KEY`, read only by `src/lib/places/server.ts` (Vercel Production and Preview, `.env.local`; never CI, cloud env or `NEXT_PUBLIC_*`); it also derives the photo-token key;
   - daily quotas per method (Text Search, Place Details, Place Photos, names as T01b recorded) as the spend cap, Place Details ≈ 6 × Text Search; the Google Cloud billing address must be outside the EEA (plan P22); deploy order quotas → `db push` → env var → merge;
   - the fixed `places_*`, `area_*` and `session_create_failed` logEvent names;
   - "Google content stored only as pool place IDs and the area's place ID and bounds (≤ 30 days)"; "Place Details is fetched on every card and result-row view (`loadPlaceViews`; the swipe page fetches current + next, the client fetches later cards and Try again from `/s/[code]/card/[card]`, a GET Route Handler because Server Actions run one at a time); never stored or cached; failures show the couldn't-load state";
   - the photo endpoint `/s/[code]/photo/[card]?t=` (AES-GCM sealed token bound to session, card and size; `canServePhoto`; no details call; `private, no-store`; Place Photos via `skipHttpRedirect=true` then a header-less image fetch, so the key never leaves `places.googleapis.com`);
   - attribution: logo on cards, "Google Maps" text on rows, photo author and "View photo" wherever a photo shows, nothing in couldn't-load states.
7. **Current status** and **architecture:** area required for new sessions; the places chip set and its fallback mapping (`toCatalogueCategories`); the old chip set kept for pre-deploy sessions (`sessions.chip_set = 'classic'`; retire later); places sessions, `pool_cards` (place ID, kind, position), `pool_status`, `decide_pool_built` / `decide_pool_fallback`, the build in `after()` (`ensurePool`), the 20 s stuck fallback, fallback to curated; swipes on pool cards in `swipes.activity_id` (FK → `swipes_card_exists` trigger); the `waiting_pool` view; new core modules (`places.ts`, `text-checks.ts`, `place-search.ts`, `pool.ts`, `place-view.ts`, `pool-state.ts`, `photo-access.ts`) and flows (`create-session.ts`, `build-pool.ts`); `src/lib/places/` (`google.ts`, `details.ts`, `photo-token.ts`, `server.ts`); the free-text and query erasure rule next to "the other person's likes are read only when…"; "Google never receives raw free text, only the model-written query"; the launch blocker.
8. **Design system:** the place card (ok, couldn't-load, loading) and place result row from the refreshed snapshot (`views/place-card.tsx`, `views/use-place-views.ts`, the place rows in `results.tsx`), the shared parts (`views/place-photo.tsx`, `views/google-maps-attribution.tsx`), the attribution colour token and the self-hosted logo in `public/google-maps/`; photos are plain `<img>` from our route, never `next/image`.
- **Schema** line: the new `sessions` columns (incl. `area_bounds_at`), `picks.free_text` / `place_query`, `pool_cards`, the five functions. **Commands:** `db:cleanup` also erases expired free text and bounds ≥ 29 days old.
- **Next 16 gotchas:** add anything that bit during T12–T18 (from task *Notes*), e.g. Route Handlers with Cache Components, Server Actions being sequential per client.

**Earlier-spec history lines** (each a dated `- YYYY-MM-DD` line under `## History`):
- `preferences`: "real-places: for places sessions, R8 is superseded by real-places D9/D22 (raw free text and a model-written query are stored until the pool is decided); R21 and R26 are amended by real-places R9/R43 (the request gains a `query` field)."
- `async-swipe`: "real-places: new sessions use places chips mapped to catalogue categories; a session that builds a pool has one shared 8-card deck and no round 2; fallen-back sessions follow this spec."
- `live-match`: "real-places: live match works unchanged on pool cards; the pop-up shows the place name already shown on the card (or its kind's label if it couldn't load) on its kind's emoji tile, no photo."
- `llm-call-log`: "real-places: in places sessions the logged per-person request and response include the query instruction and the model's `query`; R8 (on/off byte-identical) still holds; the ranking call is never logged."

**This feature's files:**
- `spec.md`: a History line: build done, the date, and the AT51 outcome (if the user ran M8: pass/fail, timing, details latency (≥ 48/50 within 3 s), currency check, query review; else "AT51 pending, by the user before merge").
- Leave the spec's `Status:` as it is (the user sets `shipped` after merge). In `plan.md`, set `Status: done` only if every task is `done`.

## Files
- Modify: `CLAUDE.md`
- Modify: `.claude/features/preferences/spec.md`, `.claude/features/async-swipe/spec.md`, `.claude/features/live-match/spec.md`, `.claude/features/llm-call-log/spec.md` (one History line each)
- Modify: `.claude/features/real-places/spec.md` (History line), `.claude/features/real-places/plan.md` (Status)

## Steps
1. Read T01's and T01b's *Notes* and every task's *Notes*.
2. Edit CLAUDE.md per items 1–8. Keep each change minimal and in the matching section; don't restate the spec.
3. Add the four History lines and this feature's History line.
4. `npm run check` (unchanged code) and `npm test`.

## Tests
No automated tests (docs only). Review (AT50), by the implementer and again in the PR:
1. `git diff CLAUDE.md` contains each of items 1–8 (tick them off in *Notes*), including the open-breaches note, the launch blocker and the D28 rule.
2. `grep -n "real-places" .claude/features/{preferences,async-swipe,live-match,llm-call-log}/spec.md` → one dated History line each.
3. CLAUDE.md says the browser never talks to Supabase or Google; `GOOGLE_PLACES_API_KEY` is listed with "never CI, cloud env or NEXT_PUBLIC_*"; it says no Google place content is stored.
4. AT49 review: `git log --oneline` shows `T01b:` before every other task commit, and the design-snapshot commit before `T16b:` and every later UI task.

## Done when
- [ ] `npm run check` and `npm test` pass
- [ ] Review items 1–4 hold (recorded in *Notes*)
- [ ] One commit on the feature branch: `T19: CLAUDE.md, earlier-spec history and AT51 record`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any code change; opening the PR (the `/ship` skill, listing M1–M11 as manual checks and the launch blocker in the description).
- Setting the spec to `shipped` (the user, after merge).

## Notes / blocked reason
Review (AT50):
1. CLAUDE.md diff has items 1-8: principle 1 (two exceptions), principle 5 (Google retention, never-stored rule, open breaches note with the launch blocker, D28 rule), principle 6 (no Google from the browser), out of scope, OpenAI bullet, new Google Places bullet, status/architecture (places sessions, `src/lib/places/`, schema, core modules, erasure rule), design-system place components, new gotchas (client handlers per c3ac952, Route Handlers/sequential actions), `db:cleanup`.
2. One 2026-11-21 History line each in preferences, async-swipe, live-match, llm-call-log (and real-places).
3. CLAUDE.md says the browser never talks to Supabase or Google; `GOOGLE_PLACES_API_KEY` is "never CI, cloud env or `NEXT_PUBLIC_*`"; no Google place content is stored.
4. AT49: `T01b:` (8833ed4) precedes T02 and every later task commit; the snapshot commit 6b2cc18 precedes `T16b:` (96ff0db) and T15-T18 UI. (T01's own blocked commit 09e0d22 is before T01b, as intended.)

AT51 (plan M8): NOT RUN. It needs real Google and OpenAI keys, which this session doesn't have. No results recorded; the user runs it before merge (latency, details >= 48/50 within 3 s, currency check, query review). The real-places spec's History says so.

Deviations: also recorded the user's D28 gate, EEA billing, plain-logo decision, the c3ac952 gotcha, and the status line in CLAUDE.md; plan.md set to `Status: done` (all tasks done). In the swipes schema line I wrote that the FK is dropped and `swipes_card_exists` checks catalogue or pool (matches the migration).
