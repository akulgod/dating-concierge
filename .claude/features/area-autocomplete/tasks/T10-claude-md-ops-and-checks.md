# T10: CLAUDE.md, ops and final manual checks

Feature: area-autocomplete
Status: done
Model: sonnet
Depends on: T09 (all earlier tasks done)
Parallel group: G (last)
Covers: AT27 (manual M9), AT28 (manual M10), AT7/AT5 live (M7 from T09, run by the user); spec privacy review items 1 and 5, D1, D5

## Goal
CLAUDE.md records the new privacy exceptions, the accepted risk, the endpoint, the modules and the ops steps, and the PR has its full manual-check list. This is the "build PR must edit CLAUDE.md" requirement in the spec (*Privacy & safety review* 1 and 5, D1, D5).

## Context to read first
- `CLAUDE.md` (whole file)
- `.claude/features/area-autocomplete/spec.md` (*Privacy & safety review*, D1, D2, D5, A5)
- `.claude/features/area-autocomplete/plan.md` (*Design summary*, *Ops & config*, P1, P6)
- `.claude/features/area-autocomplete/tasks/T01-verify-google-facts.md` *Notes* (prices, quota method name, any terms wording to quote)
- `.claude/features/area-autocomplete/tasks/T09-area-combobox-ui.md` (M1–M8)

## Design (copied from plan.md)
Edit `CLAUDE.md` only, keeping its style: short bullets, no new top-level sections. Use the wording below, adjusted only for T01's recorded facts.

1. **Principle 1**, a new sub-bullet after "Exception (real-places area)":
   "Exception (area autocomplete): while the creator types in the area field, the trimmed partial text (3–60 chars, no control characters, not contact-like) goes from our server to Google Places Autocomplete after each 300 ms pause, at most 15 times per page load. It travels in the `x-area-text` request header to `/area-suggestions`, never in a URL, with no location bias, session token or identifiers. It's never stored, cached or logged by us. Only city, district and neighbourhood suggestions reach the browser (main text, secondary text, place ID). The creator isn't told the text goes to Google as they type (accepted risk, area-autocomplete D5; covered by the D28 launch gate)."
2. **Principle 5**:
   - Add a known exception: "Known exception (area-autocomplete D1): when the creator picks a suggestion, `area_text` is Google's suggestion text (main text, plus secondary text when the whole fits in 60 chars), kept with the session for up to 7 days. Accepted terms risk against the Places terms on storing Autocomplete predictions: <T01's quoted sentence and URL>."
   - Amend the "Google place content is never stored" bullet: "… never stored, except a picked suggestion's text as `area_text` (area-autocomplete D1): only pool place IDs …".
   - In the Google ToS known exception, add that the same §4.4(a) applies to the partial text sent for suggestions.
   - In *Open breaches and risks*, add: "area autocomplete sends typed text to Google as you type, without notice (area-autocomplete D5); the launch-blocker notice must say 'as you type'."
3. **Current status**: a paragraph saying area autocomplete (suggested cities and neighbourhoods on the first screen, picked by place ID, plain-field fallback) is built on this branch; its spec and plan are in `.claude/features/area-autocomplete/`, and the Autocomplete daily quota must be set before merge.
4. **Out of scope** line: the live-API exception list adds "Google Places Autocomplete for the area field (area-autocomplete)".
5. **Stack & architecture**:
   - `src/lib/core/` bullet: add `area-suggest.ts` (`suggestableText`, `filterPredictions`, `fillTextFor`, `announceCount`, `SuggestReplySchema`) and `combobox.ts` (`comboKey`).
   - `src/lib/places/` bullet: add `autocomplete.ts` (`autocompleteAreas`) and `area-by-id.ts` (`lookupAreaById`, Place Details `id,types,viewport`).
   - `src/lib/flows/` bullet: add `handleAreaSuggest` (`area-suggest.ts`) and the client controller `createAreaSuggester` / `makeSuggestFetch` (`area-suggest-client.ts`).
   - Server Actions bullet: `createSession` takes an optional `placeId` (resolved once by ID, falls back to the text lookup).
   - Routes: "`GET /area-suggestions` (no cookie, no session; text in the `x-area-text` header) is the only other route outside `/s/[code]`."
6. **Google Places API (New)** bullet:
   - approved for real-places and area-autocomplete;
   - spend cap adds the Autocomplete method quota (T01's method name; the user's value);
   - a picked suggestion's ID lookup uses the `GetPlace` quota;
   - the fixed logEvent names add `area_suggest_failed` and `area_id_lookup_failed`;
   - deploy order for this feature: Autocomplete quota → merge (no `db push`).
7. **Design system → Components**: add "`src/app/area-combobox.tsx` (`AreaCombobox`, the landing area field with suggestions; the dropdown shows the plain `GoogleMapsLogo` at its bottom only while it has options) and `src/app/use-area-suggestions.ts`." `TextInput` has an optional `below` slot.
8. **Next 16 gotchas**, one bullet: "The suggestions endpoint reads the text from the `x-area-text` header (URI-encoded, since `fetch` rejects non-Latin-1 header values), never the URL, so Vercel request logs, history and analytics never see it. Don't move it to a query string."

PR manual checks this task adds (to *Notes*, for the PR body, with M1–M8 from T09):
- **M9 (AT27, user, Google Cloud):**
  1. Before merge, the Autocomplete daily quota is set to the chosen value (Google Cloud → APIs & Services → Places API (New) → Quotas → T01's method name).
  2. Optionally, set it to 1 temporarily and type in two searches: the second gets no list and no error, and Start still creates a session with an area (Text Search is unaffected). Then restore it.
- **M10 (AT28):**
  1. After `npm run build`, run `grep -rl "GOOGLE_PLACES_API_KEY\|places.googleapis.com" .next/static`. It prints nothing.
  2. In the browser Network panel while typing, every request goes to our origin.
  3. `grep -rn GOOGLE_PLACES_API_KEY src` lists only `src/lib/places/server.ts`.
- **M7** (from T09) is the live-quality check of type filtering and server-IP bias (plan P6). The user runs it with a real key, once, before merge.

## Files
- Modify: `CLAUDE.md`, this task file (*Notes*: the full PR manual-check list M1–M10)

## Steps
1. Read T01's *Notes* and fill in the bracketed facts (quote, URL, quota method name, price).
2. Make the eight edits above.
3. Write the PR manual-check list (M1–M10, each with its AT#s) in *Notes*.
4. Run M10 steps 1 and 3 yourself (`npm run build`, then the greps); record the output in *Notes*.
5. `npm run check`, `npm test`.

## Tests
No new automated tests. Checks:
1. `grep -n "area-autocomplete\|area autocomplete" CLAUDE.md` shows the principle 1, principle 5, current status, Places API and gotcha edits.
2. `grep -n "x-area-text" CLAUDE.md` shows the principle 1 bullet and the gotcha.
3. M10 steps 1 and 3 (manual, recorded in *Notes*).
4. `npm run check` and `npm test` green (CLAUDE.md isn't scanned, so nothing should change).

## Done when
- [x] The eight CLAUDE.md edits are made, with T01 facts filled in
- [x] *Notes* holds the PR manual-check list M1–M10 and the M10 grep output
- [x] `npm run check` and `npm test` pass
- [x] One commit on the feature branch: `T10: CLAUDE.md, ops and final manual checks`
- [x] This file's `Status:` is `done` (or `blocked` with the reason below)

## Out of scope
- Spec or plan status changes (the main session and user do those). Setting the Google quota (the user). Opening the PR (`/ship`).

## Notes / blocked reason
Done as designed. Only `CLAUDE.md` and this file changed. T01 facts filled in: ToS 3.2.3(b) quote, prices, `AutocompletePlaces` method, 500/day (D7). Extra detail beyond the task text: the Places API bullet records the prices and the monthly ceiling; principle 5's D1 exception also notes SST 3 / 14.3 and that the policies' street-address exception doesn't cover area suggestions.

M10 results (run here): `npm run build` passed. Step 1, `grep -rl "GOOGLE_PLACES_API_KEY\|places.googleapis.com" .next/static`: printed nothing (exit 1). Step 3, `grep -rn GOOGLE_PLACES_API_KEY src`: lists `src/lib/places/server.ts` (the only code reader) plus two test files that mention the name only as assertion strings (`src/app/area-suggest-route.test.ts`, `src/app/places-privacy.test.ts`). Step 2 (Network panel) is manual.

PR manual-check list (all NOT RUN unless stated; cloud session cannot show the app; M1-M3, M7 need a real key):
- M1 (AT1, AT23): type "Ko" no list; "re" shows up to 5 suggestions after about 300 ms with the logo at the bottom; one `/area-suggestions` request, no query string, `x-area-text` header.
- M2 (AT9, AT28): response `Cache-Control: private, no-store`, JSON only `main`/`secondary`/`placeId`, no cookie on the request, no request to any Google host.
- M3 (AT10, AT12): pick "Koregaon Park, Pune, ..."; field shows full text, focus stays; Start shows the area; editing after a pick removes `input[name=placeId]`.
- M4 (AT16): no key, type "Kore": no list, spinner or error; Start creates a curated session.
- M5 (AT19): JavaScript off, type "Pune", Start creates the session.
- M6 (AT20, AT21): keyboard (Down/Up wrap, Enter selects without submit, Enter with nothing highlighted submits, Escape, Tab) and screen reader (combo box, options, "5 suggestions available", silent on failure).
- M7 (AT5 live, plan P6; user, real key, once, before merge): "221B Baker Street" and "560001" give no street or postal-code suggestion; "Springfield" gives several areas; also confirms suggestions appear at all (corrected primary-type list from T01) and server-IP bias is acceptable.
- M8 (AT22): light and dark at 375 px: options at least 48 px, active left bar and sunken background, focus ring, no animation with Reduce motion.
- M9 (AT27, user, Google Cloud): (1) before merge set the Autocomplete daily quota to 500 (Google Cloud, APIs & Services, Places API (New), Quotas, method `AutocompletePlaces`; confirm the per-day row exists, T01 A6 assumption); (2) optionally set it to 1, type two searches: the second gets no list and no error, Start still creates a session with an area; then restore it.
- M10 (AT28): steps 1 and 3 run above; step 2 (every Network request while typing goes to our origin) is manual.
