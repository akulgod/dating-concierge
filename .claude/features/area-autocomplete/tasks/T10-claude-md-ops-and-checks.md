# T10: CLAUDE.md, ops and final manual checks

Feature: area-autocomplete
Status: todo <!-- todo → in-progress → done | blocked -->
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
- [ ] The eight CLAUDE.md edits are made, with T01 facts filled in
- [ ] *Notes* holds the PR manual-check list M1–M10 and the M10 grep output
- [ ] `npm run check` and `npm test` pass
- [ ] One commit on the feature branch: `T10: CLAUDE.md, ops and final manual checks`
- [ ] This file's `Status:` is `done` (or `blocked` with the reason below)

## Out of scope
- Spec or plan status changes (the main session and user do those). Setting the Google quota (the user). Opening the PR (`/ship`).

## Notes / blocked reason
