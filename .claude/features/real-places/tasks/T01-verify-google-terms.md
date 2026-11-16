# T01: Verify Google terms and API facts

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: opus <!-- reading Google Maps Platform terms and API docs and judging whether each conflicts with the spec needs judgment; nothing here is mechanical -->
Depends on: none
Parallel group: A (first; every other task depends on it)
Covers: AT49 (plan part), R41 (a); records facts that T02–T18 rely on

## Goal
A dated, sourced record (in this file's *Notes*) of every item in the spec's *Verify before building*, plus a check of each Google/OpenAI API fact the plan relies on. Either every item is compatible with the spec (`Status: done`) or building stops for the user (`Status: blocked`).

**No code, no config, no other file changes.** No API calls with a key: none is available here, and none may be added. Read public documentation only.

## Context to read first
- `CLAUDE.md` (Privacy & safety principles 1, 5, 6; OpenAI API section)
- `.claude/features/real-places/spec.md`: *Verify before building* (items 1–8), D10, D17, D20, D22, R16–R19, R25–R29, R33, R40, *Fixed lists*, *Cost per places session*, *Manual setup steps*
- `.claude/features/real-places/plan.md`: *Fixed lists*, *Integrations' pure parts* (Google client: URLs, field masks, body shapes, status mapping, parsing), *Ranking call*, *Per-person OpenAI call, places variant*
- `.claude/features/preferences/tasks/T01-verify-openai.md` *Notes*: the format and depth of an earlier verification record (copy its table style)

## Design (copied from plan.md)
T01 verifies the spec's items 1–8. On any conflict with the spec it **stops** (`blocked`), and no dependent task runs until the user decides. It may also record **plan corrections**: mechanical differences in Google field names, enum strings, type lists, URLs, header names, size limits or status codes. Later tasks apply those from this file's *Notes → Plan corrections*. Anything beyond such a mechanical correction makes T01 `blocked` for the senior-developer.

Stop conditions (set `Status: blocked`, explain, and list the decisions needed):
- Item 1 forbids storing the R29 snapshot (name, short area, rating, count, price level, photo reference, author attribution) for up to 7 days per session, or forbids storing the area's place ID or bounds for 7 days.
- Item 2 forbids proxying Place Photos through our server, or storing photo names (references) for the session's life, or photo names expire in under 8 days.
- Item 3 requires something the spec rules out (e.g. a Google map, or a Google-hosted logo the browser must load: R26 forbids any request to Google from the browser).
- Item 4 forbids sending Google Maps content (names, kind, rating, count, price) to OpenAI for ranking.
- Item 5 shows that Google may use request text for purposes the spec's privacy review doesn't describe, or keeps it in a way that needs a different principle-5 note than "under its terms" (report the wording; the user decides).
- Item 6: a v1 kind has no workable search at all (no type and no text search that works with a location restriction), or Text Search (New) can't restrict results to a rectangle.
- Item 7 or 8: daily quotas can't cap spend (no per-method daily quota), or exceeding them doesn't return an error the plan can map to a fallback.
- OpenAI: strict mode rejects a `maxLength` on a string **and** there's any other part of the plan's places schema that strict mode rejects. (`maxLength` alone being unsupported is not a stop: record it as a plan correction, and T08 drops it.)

## Files
- Modify: this file only (`Status`, *Notes*).

## Steps
1. Read Google Maps Platform's current documents. At least:
   - the Google Maps Platform Terms of Service;
   - the Maps Service Specific Terms (Places API);
   - the Places API (New) policies and attributions page;
   - the Text Search (New) reference;
   - the Place Photos (New) reference;
   - the place types Table A/Table B page;
   - the Places API usage and billing page (SKUs, field-mask tiers, free usage);
   - the quotas page;
   - the API key best practices page;
   - anything on Google Maps content and AI/ML use.

   Prefer `developers.google.com/maps/...` and `cloud.google.com/maps-platform/terms...`. Record the exact URL and today's date for each.
2. Read OpenAI's structured-outputs guide for strict-mode support of `maxLength` and of `integer` enums.
3. Fill the two tables in *Notes* (below). Quote the exact sentence for every terms item. Write "not found" rather than guessing, and mark unverified facts as *assumption*.
4. Decide `done` or `blocked` by the stop conditions. If `done`, write the *Plan corrections* table (it may be empty) and the *Hand-off* lines.
5. Run `npm run check` on the unchanged tree.

## Tests
No automated tests (no code). Manual, in this task:
1. Each of the spec's items 1–8 has a row with: the answer, a verbatim quote (terms items) or the documented fact (API items), the URL, the date checked, and a verdict of `OK`, `OK with correction` or `STOP`.
2. Each API-fact row below has an answer, a URL and a verdict.
3. If any verdict is `STOP`, `Status` is `blocked` and *Notes* lists the decisions the user needs, each with 2–4 options.
4. If `Status` is `done`, *Hand-off* states the exact attribution text/form for the place card and result row (for the user's design snapshot refresh) and the photo `Cache-Control` verdict.

## Done when
- [ ] `npm run check` passes (unchanged tree)
- [ ] Both tables in *Notes* are complete, with URLs and dates
- [ ] One commit on the feature branch: `T01: verify Google terms and API facts` (this file only)
- [ ] This file's `Status:` set to `done` or `blocked` with the reason in *Notes*

## Out of scope
- Any code, migration, `.env.example`, CLAUDE.md or spec edit (T19 writes the CLAUDE.md principle-5 note from your item-5 row).
- Calling any Google or OpenAI endpoint with a key.
- Legal conclusions. Record what the documents say and flag conflicts.

## Notes / blocked reason
Fill in below. Keep both tables.

### Spec items (Verify before building 1–8)
| # | Item | Answer | Quote / fact | Source URL | Checked | Verdict |
|---|------|--------|--------------|------------|---------|---------|
| 1 | Caching: snapshot fields for ≤ 7 days per session; place ID; area bounds (lat/lng) for ≤ 8 days; does browser caching of proxied photos count as caching | | | | | |
| 2 | Photos: proxying allowed; storing photo names and how long they stay valid; required author attribution (name, link, placement), including on a ≤ 200 px row photo | | | | | |
| 3 | Attribution when Places content is shown without a map: exact text or logo, font/colour rules; does it fit tokens; anything the browser must load | | | | | |
| 4 | Sending Places content to OpenAI (third-party AI) for ranking | | | | | |
| 5 | Google's retention and use of request data (area text, kind terms, model-written queries); EEA or other regional terms | | | | | |
| 6 | Types: each kind's accepted types exist; arcade and escape-room typing; cuisine subtypes carry `restaurant`; businessStatus values; Text Search with `locationRestriction.rectangle` | | | | | |
| 7 | Prices and free usage per SKU for the plan's field masks (area lookup mask, search mask, photo) | | | | | |
| 8 | Quotas: per-method daily quotas exist; what exceeding them returns (status, body) | | | | | |

### API facts the plan relies on
| # | Fact (plan value) | Verified value | Source URL | Verdict |
|---|------------------|----------------|------------|---------|
| F1 | Text Search URL `POST https://places.googleapis.com/v1/places:searchText`; headers `X-Goog-Api-Key`, `X-Goog-FieldMask`, `Content-Type: application/json` | | | |
| F2 | Body fields `textQuery`, `pageSize` (max 20), `languageCode`, `locationRestriction.rectangle.{low,high}.{latitude,longitude}`, `includedType`, `strictTypeFiltering` | | | |
| F3 | Response: `places[]` with `id`, `displayName.text`, `types`, `location.{latitude,longitude}`, `viewport.{low,high}`, `businessStatus` (`OPERATIONAL`, `CLOSED_TEMPORARILY`, `CLOSED_PERMANENTLY`), `rating`, `userRatingCount`, `priceLevel` (`PRICE_LEVEL_*`), `priceRange.startPrice.currencyCode`, `addressComponents[].{longText,types}`, `photos[].{name, authorAttributions[].{displayName,uri}}`; no results → `{}` | | | |
| F4 | Area mask `places.id,places.types,places.viewport` and its SKU tier; whether Text Search can be limited to region types (so "Koregaon Park, Pune" doesn't resolve to a park) | | | |
| F5 | Search mask (see plan) and its SKU tier (Enterprise because of rating/price?) | | | |
| F6 | Photo: `GET https://places.googleapis.com/v1/{photoName}/media?maxWidthPx=<n>` with `X-Goog-Api-Key` header; redirects to the image; content types; photo name format `places/<id>/photos/<ref>` | | | |
| F7 | Errors: 400/401/403/429/5xx bodies; is quota exhaustion distinguishable from rate limiting (plan: body matches `/quota/i` → `quota`) | | | |
| F8 | Area types: the plan's accepted list (`locality`, `postal_town`, `sublocality`, `sublocality_level_1..5`, `neighborhood`, `administrative_area_level_2/3`, `colloquial_area`) and precise list (`street_address`, `route`, `intersection`, `premise`, `subpremise`, `establishment`, `point_of_interest`, `postal_code`, `plus_code`, `street_number`) | | | |
| F9 | Kind table: `restaurant`, `bar`/`pub`/`wine_bar`, `cafe`/`coffee_shop`, `bowling_alley`, arcade (`amusement_center`? a dedicated type?), escape room (a type? else text term + `amusement_center`/`tourist_attraction`), `park` (`city_park`? `garden`?), `museum`; which of these `includedType` accepts | | | |
| F10 | Maps URL `https://www.google.com/maps/search/?api=1&query=<name>&query_place_id=<id>` opens the place | | | |
| F11 | OpenAI strict mode: `maxLength` on a string; `integer` items with `enum`; `maxItems` | | | |

### Plan corrections
| Where (plan section / task) | Plan value | Corrected value | Source |
|---|---|---|---|

### Hand-off
- Attribution for the design snapshot (place card and result row):
- Photo `Cache-Control` verdict (keep `private, no-store`, or what is allowed):
- Principle-5 wording for CLAUDE.md (T19), with URL and date:
