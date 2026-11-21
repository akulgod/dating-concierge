# T01: Verify Google facts and terms

Feature: area-autocomplete
Status: todo <!-- todo → in-progress → done | blocked -->
Model: opus <!-- reading Google Maps Platform terms and judging whether each conflicts with the spec's decisions needs judgment -->
Depends on: none
Parallel group: A (first; every other task depends on it)
Covers: spec *Verify before building* items 1–5; plan P6, P8; facts that T04–T06 and T10 rely on

## Goal
This file's *Notes* end up holding a dated, sourced record of the spec's *Verify before building* items 1–5, plus the API facts the plan relies on. Then either every item is compatible with the spec (`Status: done`) or building stops for the user (`Status: blocked`).

**No code, no config, no other file changes.** No API calls with a key (none is available here). Read public documentation only.

## Context to read first
- `CLAUDE.md`: Privacy & safety principles 1, 5, 6, 7; the *Google Places API (New)* section.
- `.claude/features/area-autocomplete/spec.md`: *Verify before building*, R3, R5, R10, R13, R21, R25, D1, D3.
- `.claude/features/area-autocomplete/plan.md`: *Fixed values*, *Server logic* (Google clients), *Integrations*, P6, P8.
- `.claude/features/real-places/tasks/T01b-verify-details-avatars-logo.md` *Notes*: the format and depth of the earlier record. Copy its table style.

## Design (copied from plan.md)
Facts the plan assumes, each to be confirmed or corrected:
- A1 Endpoint `POST https://places.googleapis.com/v1/places:autocomplete`, header `X-Goog-Api-Key`, optional `X-Goog-FieldMask`, with mask `suggestions.placePrediction.placeId,suggestions.placePrediction.types,suggestions.placePrediction.structuredFormat`.
- A2 Body `{ input, languageCode: "en", includedPrimaryTypes: ["locality","sublocality","neighborhood","postal_town","administrative_area_level_3"] }`. At most 5 types; type collections like `(regions)` / `(cities)` can't be mixed with types. Each type name must be accepted (Table A or Table B). Does `sublocality` match places whose primary type is `sublocality_level_1`?
- A3 Response: `suggestions[].placePrediction.{ placeId, types[], structuredFormat.mainText.text, structuredFormat.secondaryText.text }`; `queryPrediction` entries appear only with `includeQueryPredictions: true`.
- A4 With no `locationBias` / `locationRestriction`, does the API bias by the caller's IP? (If so, that's our server's IP, P6.)
- A5 Error codes: quota exhaustion is HTTP 429 (`RESOURCE_EXHAUSTED`), auth failures 401/403, invalid input 400.
- A6 Quota method name for Autocomplete (New) in Google Cloud (expected `AutocompletePlaces`), and that it's separate from `SearchText` and `GetPlace`.
- A7 Place Details (New) `GET /v1/places/{id}?languageCode=en` with mask `id,types,viewport`: which SKU (expected Essentials), list price per 1,000, free monthly cap; how that compares with Text Search for the same fields (spec item 2). An unknown or forged ID returns 400 or 404 (either is a failure for us, so the text path runs).
- A8 Autocomplete (New) price per request without a session token (spec item 3), the free monthly cap, and the estimated cost per created session at 3–5 requests.

Spec items to answer with verbatim quotes:
1. Type filters (= A2), and whether our server-side filter (R3) is enough on its own.
2. Place Details field mask and SKU (= A7).
3. Billing without a session token (= A8).
4. The Maps Service Specific Terms on storing Autocomplete prediction text (D1 accepts this as a risk; record the exact sentence), and the attribution rule for suggestions shown without a Google map (R21: we show the self-hosted plain logo at the bottom of the dropdown). Is that placement enough, and is "Google Maps" text acceptable instead?
5. Vercel Web Analytics (`@vercel/analytics`) records page views and route changes only, not `fetch` URLs (principle 7).

Stop conditions (set `Status: blocked`, explain, and list the decisions needed, each with 2–4 options):
- The terms forbid showing Autocomplete predictions without a Google map, or require something the spec rules out (a Google-hosted logo, a map, a browser request to Google).
- Autocomplete (New) can't be called without a session token, or without some form of location bias in the body.
- There's no per-method daily quota for Autocomplete, or exhausting it doesn't return an error the plan maps to a failure.
- The terms on storing prediction text are stricter than "may not cache/store" (e.g. they also forbid displaying the text after the session), so D1 needs rethinking. Report the wording; the user decides.

Not a stop: different type names, mask paths, URL shapes, SKU or quota names. Record them as **plan corrections**.

## Files
- Modify: this file only (`Status`, *Notes*).

## Steps
1. Read the current documents and record each URL and today's date. At least:
   - the Autocomplete (New) reference and overview;
   - the place types page (Table A / Table B, type collections);
   - Place Details (New);
   - Places API usage and billing (SKUs and prices);
   - the quotas page;
   - the Places API policies and attributions page;
   - the Maps Service Specific Terms (Places);
   - Vercel Web Analytics docs (what's collected).

   Prefer `developers.google.com/maps/...`, `cloud.google.com/maps-platform/terms...` and `vercel.com/docs/analytics...`.
2. Fill the two tables in *Notes*: spec items 1–5, and facts A1–A8. Quote the exact sentence for every terms item. Write "not found" rather than guessing; mark unverified facts as *assumption*.
3. Decide `done` or `blocked` by the stop conditions. If `done`, write the *Plan corrections* table (it may be empty) and a *Hand-off* list: anything T04, T05, T06 or T10 must apply. T10 copies prices and the quota method name into CLAUDE.md.
4. Run `npm run check` on the unchanged tree.

## Tests
No automated tests (no code). Manual, in this task:
1. Each of spec items 1–5 has a row with the answer, a verbatim quote (terms items) or the documented fact, the URL, the date checked, and a verdict of `OK`, `OK with correction` or `STOP`.
2. Each of A1–A8 has an answer, a URL and a verdict.
3. If any verdict is `STOP`, `Status` is `blocked` and *Notes* lists the decisions the user needs.

## Done when
- [ ] Both tables are complete, with URLs and dates
- [ ] *Plan corrections* and *Hand-off* are written (or `blocked` with decisions listed)
- [ ] `npm run check` passes (tree unchanged)
- [ ] One commit on the feature branch: `T01: Verify Google facts and terms`
- [ ] This file's `Status:` is `done` or `blocked`

## Out of scope
- Editing plan.md, spec.md, other tasks or CLAUDE.md (T10 does CLAUDE.md; the senior-developer applies non-mechanical changes).
- Any request to Google with a key.

## Notes / blocked reason
### Spec items
| # | Question | Answer + quote | URL | Checked | Verdict |
|---|----------|----------------|-----|---------|---------|

### API facts
| # | Assumed | Actual | URL | Checked | Verdict |
|---|---------|--------|-----|---------|---------|

### Plan corrections

### Hand-off
