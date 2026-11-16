# T19: CLAUDE.md, earlier-spec history and AT51 record

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T18 (all code tasks done); the user's AT51 run (plan M8) results, if available
Parallel group: K (last)
Covers: AT50, AT51 (record), AT49 (review); R42

## Goal
CLAUDE.md describes real places as built: the new principle-1 and principle-5 exceptions, principle 6, scope, the OpenAI and Google bullets, architecture and design-system notes. The four earlier specs get a dated history line. This feature's spec and plan record the AT51 outcome. No code changes.

## Context to read first
- `CLAUDE.md` (all of it: keep its style, short bullets, no duplication)
- `.claude/features/real-places/spec.md` → *CLAUDE.md changes* (items 1–8), R42, D9, D10, D22
- `.claude/features/real-places/plan.md` (as built: module names, deploy order, log names, the answers to *Questions for the user*)
- `.claude/features/real-places/tasks/T01-verify-google-terms.md` → *Notes* (item 1 verdict, item 5 wording, URL and date, attribution form)
- Every task file T02–T18 *Notes* (deviations to reflect)
- `.claude/features/preferences/spec.md`, `.claude/features/async-swipe/spec.md`, `.claude/features/live-match/spec.md`, `.claude/features/llm-call-log/spec.md` (their `## History` sections)

## Design (copied from the spec's *CLAUDE.md changes*, to apply as written, adjusted to what was built)
1. **Principle 1:** add two exceptions:
   - (a) "Exception (real-places area): every new session needs a city or neighbourhood (2–60 chars) typed by the creator. It's resolved by Google Places at create to a city, district or neighbourhood (exact addresses, routes and postal codes are refused), shown only to the two participants, sent to Google as the search area, and deleted with the session. If the lookup fails, nothing is stored and the session is curated. No GPS, no coordinates shown, no maps."
   - (b) "Exception (real-places free text and query): in a session with a resolved area and no decided pool, the per-person OpenAI call at submit also returns `query`, a model-written place search (≤ 40 chars, ≤ 6 words, letters, digits, spaces and `' - & ,` only, no contact-like content; anything else is discarded and that person gets chip searches only). Each participant's trimmed free text (≤ 200 chars) and accepted query are stored with their picks from submit until the session's pool is decided. Google Places receives only the query (one person's query per request, no identifiers), never the raw text. OpenAI receives the raw text in the per-person call and again in the one ranking call (labelled person 1 / person 2). Both are erased in the same write that stores the pool or the fallback, and otherwise by the daily cleanup once the session has expired (at most 7 days plus up to a day). Raw text containing `@`, `http`, `www.` or 7+ consecutive digits is never stored. Neither is ever logged, shown to anyone after submit (its author included) or sent to a browser. This supersedes preferences R8, and amends R21 and R26, for these sessions only. In other sessions the per-person request is byte-identical to before. llm-call-log logs the per-person call as before, so in places sessions its row includes the query instruction and the model's `query`; the request is still identical with logging on or off. Remove with the feature."
2. **Principle 5:**
   - add a known exception for Google's retention of the area text, kind terms and model-written queries, worded from T01's item-5 row, with the source URL and the date checked;
   - note the pool snapshot: "Per pool card, the place's name, short area, rating, count, price level and price currency code, photo reference and attribution are stored for the session's life (deleted with it)" (the currency code is the spec amendment of 2026-11-16), plus T01's terms-check outcome.
3. **Principle 6:** add "The browser never talks to Google: photos are proxied by the server, and Maps links send no referrer."
4. **Out of scope:** "location" becomes "location beyond the typed area (real-places)"; "live APIs" excepts Google Places (real-places) as well as OpenAI.
5. **OpenAI API:**
   - approved for preferences (in places sessions the per-person call also returns a search query, R43) and for real-places ranking (Google place content and both people's stored raw free text; never logged by llm-call-log);
   - under `src/lib/llm/`, note that the per-person request has a places variant with the `query` field (`matchPlacesInterests`), that the non-places request is unchanged (fixture test), and that `rank.ts` is the ranking call (no recorder) using the shared `chatAttempt`.
6. **New Google Places bullet:**
   - server-only `GOOGLE_PLACES_API_KEY`, read only by `src/lib/places/server.ts` (Vercel Production and Preview, `.env.local`; never CI, cloud env or `NEXT_PUBLIC_*`);
   - the daily quotas as the spend cap;
   - the deploy order (quotas → `db push` → env var → merge);
   - the fixed `places_*` (including `places_build_failed`), `area_*` and `session_create_failed` logEvent names (the last two added by the spec amendment of 2026-11-16; `session_create_failed` replaced `createSession`'s `console.error(err)`);
   - "Google content stored only as the pool snapshot and the area's place ID and bounds"; no Place Details calls;
   - the photo endpoint gate (`/s/[code]/photo/[card]`, `canServePhoto`, `private, no-store`).
7. **Current status** and **architecture:**
   - the area is required for new sessions;
   - the places chip set and its fallback mapping (`toCatalogueCategories`); the old chip set kept for pre-deploy sessions (`sessions.chip_set = 'classic'`; retire later);
   - places sessions, the pool (`pool_cards`, `pool_status`, `decide_pool_built` / `decide_pool_fallback`), the build in `after()` (`ensurePool`), the 20 s stuck fallback, fallback to curated;
   - swipes on pool cards go into `swipes.activity_id` (FK replaced by the `swipes_card_exists` trigger);
   - the `waiting_pool` view; new core modules (`places.ts`, `text-checks.ts`, `place-search.ts`, `pool.ts`, `place-card.ts`, `pool-state.ts`, `photo-access.ts`) and flows (`create-session.ts`, `build-pool.ts`);
   - the free-text and query erasure rule next to "the other person's likes are read only when…";
   - "Google never receives raw free text, only the model-written query".
8. **Design system:** the place card and place result row components from the refreshed snapshot (`views/place-card.tsx`, `views/place-photo.tsx`, the place rows in `results.tsx`); photos are plain `<img>` from our route, never `next/image`.
- Also add to **Next 16 gotchas** anything that bit during T12–T18 (from the task *Notes*), e.g. Route Handlers with Cache Components, if any.
- Update the **Schema** line (new columns, `pool_cards`, the four functions) and **Commands** (`db:cleanup` also erases expired free text).

**Earlier-spec history lines** (each a dated `- YYYY-MM-DD` line under `## History`):
- `preferences`: "real-places: for places sessions, R8 is superseded by real-places D9/D22 (raw free text and a model-written query are stored until the pool is decided); R21 and R26 are amended by real-places R9/R43 (the request gains a `query` field)."
- `async-swipe`: "real-places: new sessions use places chips mapped to catalogue categories; a session that builds a pool has one shared 8-card deck and no round 2; fallen-back sessions follow this spec."
- `live-match`: "real-places: live match works unchanged on pool cards; the pop-up shows the place name on its kind's emoji tile, no photo."
- `llm-call-log`: "real-places: in places sessions the logged per-person request and response include the query instruction and the model's `query`; R8 (on/off byte-identical) still holds; the ranking call is never logged."

**This feature's files:**
- In `spec.md`, add a History line: the build is done, with the date, and the AT51 outcome (if the user has run M8: pass/fail, and the timing and quality findings; else "AT51 pending, by the user before merge").
- Leave the spec's `Status: building` as it is (the user sets `shipped` after merge). In `plan.md`, set `Status: done` only if every task T01–T18 is `done`.

## Files
- Modify: `CLAUDE.md`
- Modify: `.claude/features/preferences/spec.md`, `.claude/features/async-swipe/spec.md`, `.claude/features/live-match/spec.md`, `.claude/features/llm-call-log/spec.md` (one History line each)
- Modify: `.claude/features/real-places/spec.md` (History line), `.claude/features/real-places/plan.md` (Status)

## Steps
1. Read T01's *Notes* and every task's *Notes*.
2. Edit CLAUDE.md per items 1–8. Keep each change minimal and in the matching section; don't restate the spec.
3. Add the four History lines and this feature's History line.
4. `npm run check` (unchanged code) and `npm test`.

## Tests
No automated tests (docs only). Review (AT50), done by the implementer and again in the PR:
1. `git diff CLAUDE.md` contains each of items 1–8 (tick them off in *Notes*).
2. `grep -n "real-places" .claude/features/{preferences,async-swipe,live-match,llm-call-log}/spec.md` → one dated History line each.
3. CLAUDE.md still says the browser never talks to Supabase, and now also Google; `GOOGLE_PLACES_API_KEY` is listed with "never CI, cloud env or NEXT_PUBLIC_*".
4. AT49 review: `git log --oneline` shows the design-snapshot commit before `T15:` and every later UI task.

## Done when
- [ ] `npm run check` and `npm test` pass
- [ ] Review items 1–4 hold (recorded in *Notes*)
- [ ] One commit on the feature branch: `T19: CLAUDE.md, earlier-spec history and AT51 record`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any code change; opening the PR (the `/ship` skill does that, listing M1–M10 as manual checks).
- Setting the spec to `shipped` (the user, after merge).

## Notes / blocked reason
