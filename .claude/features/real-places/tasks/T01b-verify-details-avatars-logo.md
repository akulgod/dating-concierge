# T01b: Verify Place Details, avatars, logo files and the fetch-on-view reading

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: opus <!-- reading Google's docs and policies and judging whether each conflicts with the spec needs judgment; nothing here is mechanical -->
Depends on: T01 (done; its record is the format to follow)
Parallel group: A (alone; every other task depends on it)
Covers: AT49 (plan part), R41 (a); records facts T02–T18 rely on

## Goal
A dated, sourced record in this file's *Notes* of the spec's *Verify before building* items **9 to 12**, plus the API facts the revised plan relies on for Place Details, photos, avatars and quotas. Either every item is compatible with the spec (`Status: done`) or building stops for the user (`Status: blocked`).

**No code, no config, no other file changes.** No API calls with a key (none exists here, and none may be added). Read public documentation only; downloading a logo file to inspect it is fine, but don't commit it.

## Context to read first
- `CLAUDE.md` (Privacy & safety principles 1, 5, 6)
- `.claude/features/real-places/spec.md`: D24, D16, R26–R29, R45–R48, *Verify before building* (all 12 items), *Cost per places session*, *Manual setup steps*, *Accepted terms breaches and risks*
- `.claude/features/real-places/plan.md`: *Fixed lists* (patterns), *Integrations' pure parts* (details client, photo token), *Actions and routes* (photo and card routes), *UI* (attribution form), *Decisions* P14–P20
- `.claude/features/real-places/tasks/T01-verify-google-terms.md` → *Notes* (sources list, table style and depth; items 1–3 quotes you build on)

## Design (copied from plan.md)
T01b verifies items 9–12. On any conflict with the spec it **stops** (`blocked`) and no dependent task runs until the user decides. It may also record **plan corrections**: mechanical differences in URLs, field-mask strings, field names, host names, ID or photo-name patterns, size parameters, status codes, SKU or quota-method names. Later tasks apply them from *Notes → Plan corrections*. Anything beyond a mechanical correction makes T01b `blocked` for the senior-developer.

What the plan assumes (check each):
- Details request: `GET https://places.googleapis.com/v1/places/{placeId}?languageCode=en`, headers `X-Goog-Api-Key` and `X-Goog-FieldMask: id,displayName,addressComponents,rating,userRatingCount,priceLevel,priceRange,photos` (no `places.` prefix). Response: `photos[].name`, `photos[].googleMapsUri`, `photos[].authorAttributions[].{displayName, uri, photoUri}`.
- Patterns: `PLACE_ID_RE = /^[A-Za-z0-9_-]{1,300}$/`, `PHOTO_NAME_RE = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/`, `AVATAR_HOST_RE = /^lh[3-6]\.googleusercontent\.com$/`, `GOOGLE_LINK_HOST_RE = /^(?:[a-z0-9-]+\.)*google\.com$/` (author `uri` and photo `googleMapsUri` hosts).
- Avatar size: an avatar URL ending `=s<digits>` (optionally `-<options>`) can be resized by replacing the digits (`=s64`).
- Photo media: GET `…/v1/{photoName}/media?maxWidthPx=<n>` with `X-Goog-Api-Key`, redirect followed server-side.
- Quota method names for the user's Google Cloud step: `SearchText`, `GetPlace`, `GetPhotoMedia`.

Stop conditions (set `Status: blocked`, explain, list the decisions needed with 2–4 options each):
- **Item 9:** the plan's details mask can't return any field R45 needs (name, address parts, rating, count, price level, price currency, photo with author name/link/avatar and the photo's Maps link); or Place Details can't be called by place ID alone from a server.
- **Item 10:** the policies require the browser to load the avatar from Google, or forbid fetching it server-side; or avatar URLs aren't fetchable without a key and without cookies.
- **Item 11:** the official logo files can't be self-hosted (served from our origin), or committing them to a repo is forbidden.
- **Item 12:** anything forbids: ranking from search results held in memory during one build; storing only place IDs; fetching details for the **current and next** card on a screen load (rather than only on an explicit interaction); keeping a fetched view in browser memory until the swipe screen unmounts (P16); or showing a result row from a fresh fetch on each results load.
- The Place Details price per 1,000 for the plan's mask is more than 2× the spec's $20 global estimate (the spec's cost table would be materially wrong; the user decides).

Not a stop (record as a plan correction or a note): a different field name, host, pattern, size parameter, SKU name or quota-method name; a details 404 shape; place-ID refresh guidance.

## Files
- Modify: this file only (`Status`, *Notes*).

## Steps
1. Read, at least:
   - Place Details (New) guide and REST reference (`places.get`), including the field-mask SKU tables;
   - the Place resource reference (`Photo`, `AuthorAttribution`, `googleMapsUri`);
   - Place IDs overview (storing, refreshing, obsolete IDs, `NOT_FOUND`);
   - Place Photos (New) (media endpoint, redirects, and what it says about `authorAttributions.photoUri`);
   - Policies and attributions for Places API (photo/author attribution, logo download and usage, "Store exempt identifiers such as the place ID to fetch fresh details when a user interacts with a place", caching);
   - Places usage and billing, and the global and India price lists (Place Details SKU for the mask, monthly free allowance);
   - the quotas/report-monitor pages for the per-method quota names;
   - Google Maps Platform ToS §3.2.3 (caching, rehosting), as T01 already quoted.

   Prefer `developers.google.com/maps/...` and `cloud.google.com/maps-platform/terms...`. Record each URL and today's date.
2. Fill the two tables in *Notes* (copy T01's table style). Quote the exact sentence for every terms or policy item. Write "not found" rather than guessing; mark unverified facts as *assumption*.
3. Decide `done` or `blocked` by the stop conditions. If `done`, write *Plan corrections* (may be empty) and *Hand-off*.
4. `npm run check` on the unchanged tree.

## Tests
No automated tests (no code). Manual, in this task:
1. Items 9–12 each have a row: answer, verbatim quote (policy items) or documented fact (API items), URL, date, verdict `OK`, `OK with correction` or `STOP`.
2. API-fact rows (below) each have an answer, a URL and a verdict:
   - G1 details URL, headers, mask string, `languageCode`;
   - G2 the mask's SKU (Essentials/Pro/Enterprise) and price per 1,000 (global and India) and monthly free allowance;
   - G3 details response field names for every field in `PlaceDetails` (plan *Pure core*), including `photos[].googleMapsUri` and `authorAttributions[].photoUri`, and whether `uri`/`photoUri` are protocol-relative;
   - G4 status and body for an unknown or obsolete place ID; whether a response `id` can differ from the requested one; refresh guidance;
   - G5 place-ID character set and maximum length (checks `PLACE_ID_RE`);
   - G6 avatar host(s) and size parameter (checks `AVATAR_HOST_RE`, `avatarUrlAtSize`); whether the avatar URL redirects;
   - G7 author `uri` and photo `googleMapsUri` hosts (checks `GOOGLE_LINK_HOST_RE`);
   - G8 per-method quota names for Text Search, Place Details and Place Photos;
   - G9 official logo download URL, formats (SVG/PNG), variants (outlined/plain, light/dark), and any licence text on hosting them.
3. If any verdict is `STOP`: `Status: blocked`, and *Notes* lists the decisions the user needs.
4. If `done`: *Hand-off* states the logo files to put in the design snapshot (names, variants, where to download), the avatar size approach, and confirms or corrects the quota names for the plan's *Manual steps*.

## Done when
- [ ] `npm run check` passes (unchanged tree)
- [ ] Both tables in *Notes* are complete, with URLs and dates
- [ ] One commit on the feature branch: `T01b: verify Place Details, avatars, logo files and the fetch-on-view reading` (this file only)
- [ ] This file's `Status:` set to `done` or `blocked` with the reason in *Notes*

## Out of scope
- Rerunning or editing T01's verdicts.
- Any code, migration, `.env.example`, CLAUDE.md, spec or design-snapshot edit.
- Calling any Google endpoint with a key. Legal conclusions.

## Notes / blocked reason
