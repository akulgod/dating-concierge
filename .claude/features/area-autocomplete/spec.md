# Area autocomplete

Status: draft
Slug: area-autocomplete
Build order: new (after real-places)
Depends on: real-places (area lookup `lookupArea`, `classifyArea`, `parseArea`, `createSession`, the self-hosted Google Maps logo, the `GOOGLE_PLACES_API_KEY` server-only rule), design-system (tokens, global focus ring)

## Summary
On the first screen, the "Where?" field shows up to 5 suggested cities, districts and neighbourhoods as the creator types, so they pick one instead of free-typing. Suggestions come from Google Places Autocomplete (New), called only from our server. The field stays a plain text field underneath: if suggestions are missing or fail, typing and Start work exactly as today. Picking a suggestion passes a place ID so the existing create step can resolve the area from the ID instead of from text.

## Problem & users
- **Creator** (the only role on this screen; anonymous at this point, no cookie yet). Free-typing an area fails with "We couldn't find that place" when spelled differently, or ambiguous names (e.g. "Springfield") resolve to the wrong city silently.
- **Visitor / Guest:** not on this screen. Nothing changes for them.
- Why it matters: the first screen is the first impression and the one place a mistyped area stops the loop.

## Scope
**In scope**
- A server endpoint that returns area suggestions for the typed text.
- A combobox on the create form, with keyboard and screen-reader support.
- Passing the picked place ID to create.
- Google attribution on the dropdown, fallback behaviour, abuse and spend limits.

**Out of scope** (this feature)
- Autocomplete anywhere else (picks free text, "Swipe again", which reuses the stored area).
- Addresses, streets, postal codes, businesses, "use my location", GPS, IP-based location bias, maps.
- Remembered or recent areas, a fixed city list (rejected by the user).
- The Terms/Privacy pages and location notice (real-places launch blocker, its own spec).
- Accounts, rate limiting backed by our own storage of IPs.

**Later**
- Session tokens, if billing review says they pay off.
- Languages other than English for suggestions.

## User stories
- As a creator, I want suggestions while I type so that I pick a real city or neighbourhood without spelling it perfectly.
- As a creator on a bad connection or when Google is down, I want to type and press Start as before so that nothing blocks me.
- As a keyboard or screen-reader user, I want to choose a suggestion without a mouse.

## Requirements

**Suggestions**
- **R1** After the creator has typed at least 3 characters (trimmed) in the "Where?" field and paused for 300 ms, the system must request suggestions for the current text. No request is made for fewer than 3 characters, for text over 60 characters, for text that `parseArea` would refuse as contact-like (`@`, `http`, `www.`, 7+ digits) or that contains control characters, or while the field is disabled.
- **R2** The system must show at most 5 suggestions, each as Google returned it (main text and secondary text, unedited), in Google's order.
- **R3** Only suggestions for cities, districts, neighbourhoods and similar areas (the types `classifyArea` accepts) may be shown. Addresses, streets, intersections, businesses, points of interest, postal codes and plus codes must never be shown, whatever the creator types. This filter is applied on our server to Google's response, in addition to any type restriction in the request.
- **R4** A new response must replace the list only if it answers the current text. A late response for older text must be dropped, and an in-flight request must be cancelled when the text changes.
- **R5** Suggestions must not use the creator's location: no coordinates, no IP-derived location bias, no region hint from the browser. The request language is English, as in the existing area lookup.
- **R6** The endpoint's reply to the browser must contain only, per suggestion: display text, secondary text and place ID. No coordinates, bounds or types.
- **R7** Suggestions are never stored, cached or logged by us: not in the database, not in the server's memory across requests, not in HTTP caches (`private, no-store`), not in logs or analytics. The browser keeps only the current list in memory.

**Selecting**
- **R8** The creator can select a suggestion with a click or tap or the keyboard (R17). Selecting fills the field with the suggestion's text (main text, plus secondary text when the whole fits in 60 characters; otherwise main text only; a suggestion whose main text alone is over 60 characters is not shown), closes the list, and keeps focus in the field.
- **R9** After selecting, the form submits the selected place ID alongside the field text. Any edit of the field after selecting must discard the place ID, so text and ID never disagree.
- **R10** On create, if a place ID is present, the server must resolve the area from that ID with one Google lookup and apply the same area rules as today (`classifyArea`: a precise or non-area place is refused with the existing "exact address" message, a place with no usable bounds is refused as not found). The place ID is untrusted input: it must match the place-ID format check or be ignored.
- **R11** If the ID lookup fails (Google error, timeout, key missing) or the ID is malformed, create must fall back to the existing text lookup of the field text, with today's outcomes (area resolved, refused, or, when Google is unavailable, a curated session with no area).
- **R12** The existing area validation must be unchanged: the field text must still be 2 to 60 characters, no control characters, not contact-like, and is checked on the server whether or not a suggestion was picked. Typing 2 characters and pressing Start remains valid (suggestions need 3, submitting needs 2). Picking a suggestion is never required to start a session.
- **R13** The stored area text is the field text at submit (picked suggestion text or typed text), subject to open question 1.

**Fallback and failure**
- **R14** If there is no Google key, Google fails (timeout 3 s, network error, 429, 401/403, 5xx, invalid response) or the daily quota is exhausted, the suggestions endpoint must return an empty list, and the form must behave as a plain text field: no error message, no spinner left behind, Start works.
- **R15** After 3 consecutive failed or empty-because-failed suggestion requests on one page load, the form must stop requesting suggestions until the page is reloaded.
- **R16** The form must work with JavaScript disabled or not yet loaded exactly as the plain field does today (the field is a real input in the form; the place ID is optional).

**Accessibility**
- **R17** The field must follow the ARIA combobox pattern with a list box: the input has role `combobox`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls` and `aria-activedescendant`; options have role `option` and `aria-selected`. Keyboard: Down and Up move the active option (wrapping), Enter selects the active option, Enter with no active option submits the form with the typed text, Escape closes the list without clearing the text, Tab closes the list and moves on without selecting. Focus never leaves the input.
- **R18** A polite live region must announce the number of suggestions when the list opens or changes ("5 suggestions available", "No suggestions") and must say nothing when the list is closed for a failure.
- **R19** Each option's tap target must be at least 48 px high. The active option must be distinguishable without colour alone (marker plus background). The existing label, help text and error association of the field must still work.
- **R20** The dropdown uses design tokens only (surface, line, ink and focus tokens; no Tailwind palette colours, no hex, no `dark:` variants), works in light and dark themes, and uses no animation that ignores `prefers-reduced-motion`.

**Attribution and disclosure**
- **R21** Whenever suggestions are visible, the dropdown must show the self-hosted Google Maps logo (the plain one used on place cards) at its bottom, because the suggestions are not shown on a Google map. Nothing from Google is shown when the list is empty or closed.
- **R22** The field's help text must tell the creator that what they type is sent to Google to suggest places (proposed copy below). This does not replace the Terms/Privacy launch blocker.

**Abuse, quota and spend**
- **R23** The suggestions endpoint must be a GET that needs no cookie, and must reject (empty list, no Google call) requests that are not same-origin as judged by browser fetch metadata or Origin, and requests whose text fails the checks in R1.
- **R24** The system must make at most 15 suggestion requests per page load of the form (client-side cap). Beyond that the field behaves as plain text.
- **R25** Per-request Google cost must be bounded by a daily quota on the Autocomplete method set in Google Cloud (a manual step, value in A5). Exhausting it must trigger R14 for everyone until the quota resets, and must not affect session creation, which uses its own method quotas.
- **R26** The endpoint must call Google only through the existing server-only module that reads `GOOGLE_PLACES_API_KEY`; the key never reaches the browser, a URL, or a log. The browser never contacts Google (principle 6).
- **R27** The system must not store or log IP addresses, the typed text, or place IDs for this feature. Only fixed log event names are allowed (proposed: `area_suggest_failed`, with the existing `places_fallback:no_key`).

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Partial area text (3 to 60 characters) per request, up to 15 per page load | Creator typing | Our server in transit (not stored or logged); Google (area search input) | Not stored by us. Google may retain it under Maps Platform ToS §4.4(a), no period stated |
| Suggestion list (text, place IDs) | Google, via our server | The creator's browser, in memory | Gone on reload; never stored by us |
| Picked place ID | Creator's selection | Our server, then used once to resolve the area | Stored as the area's place ID with the session (existing), deleted with it |
| Stored area text | Field text at submit | The two participants (existing) | Deleted with the session (existing); see open question 1 |
| Requester IP, user agent | Network | Vercel and Google (as any request); not us | We store nothing |

## Privacy & safety review
1. **No personal data:** Partial text typed in an area field can in theory contain personal data (someone typing their street). The existing area exception already sends the typed area to Google, but only once, after the creator pressed Start; autocomplete sends it per pause, before the creator decides. Mitigations: 3-character minimum, contact-like text never sent (R1), address-like suggestions never shown (R3), no location bias or identifiers (R5, R27), help text discloses it (R22). **Needs a CLAUDE.md principle 1 edit** in the build PR: the area exception extends to partial text sent for suggestions, never stored or logged by us. Flagged, not assumed.
2. **Nobody sees the other person's swipes:** not touched.
3. **Results only after both finish:** not touched.
4. **Links unguessable, 2 people:** not touched. The endpoint is not tied to any session or link.
5. **Short retention:** nothing of ours is retained (R7, R27). Google may retain suggestion inputs (same ToS §4.4(a) known exception as the area lookup). **Conflict to resolve:** CLAUDE.md says "Google place content is never stored". The stored area text, if it is a picked suggestion's text, is Google-provided text (open question 1). The place ID and bounds rules (30 days, `erase_old_area_bounds`) are unchanged.
6. **Server-only data access:** The browser calls only our endpoint (R26). The key stays in `src/lib/places/server.ts`. The logo is self-hosted (R21). Same-origin check (R23) so other sites can't use our endpoint as a free proxy from a visitor's browser.
7. **Analytics:** no custom events or props; the typed text must never reach analytics. The endpoint's query string carries partial area text, so the endpoint path must not be sent by analytics (Web Analytics tracks page views, not fetches; verify in build).

Google terms (no legal conclusions; verify before building, see "Verify before building"): Maps Service Specific Terms on Places caching (prediction text and place names may not be cached or stored; place IDs may), Autocomplete session-token billing, and the attribution rule for suggestions shown without a Google map. The already accepted breaches (no Terms/Privacy pages, no location notice; D28 launch gate) apply to this feature too and are made slightly worse: more data goes to Google, earlier. It does not change the launch blocker list, but the notice should now say "as you type".

Abuse scenarios considered:
- **Using the endpoint to find or identify a person:** returns only city/district/neighbourhood text and IDs, never addresses, coordinates or businesses (R3, R6). No location bias, so it can't be steered to a person's surroundings. Not linked to any session.
- **Scripted calls to burn Google budget:** unauthenticated, so no per-user limit. Bounded by the Autocomplete daily quota (R25), same-origin check, 3-character and 60-character limits (R23, R1). Same posture as the existing OpenAI and Google quotas. Not bounded per IP (open question 2).
- **Using Google as a free autocomplete service for other sites:** the same-origin check blocks browsers on other sites; server-side scripts can still forge headers, so the quota is the real bound.
- **Probing the endpoint with contact details or addresses:** refused before any Google call (R1), and address-typed suggestions are dropped (R3).
- **Mismatched place ID and text** (someone submits the ID of one city and the text of another, to show a misleading area to the guest): the text is already free user input today, so no new exposure; the ID is re-validated (R10).
- **Catfishing, stalking, harassment, retaliation:** no personal data, no accounts and no messaging; this feature adds none.

## Acceptance tests
- **AT1** (R1, R2, R8) Given the create form with a working key, When the creator types "Kore" and pauses 300 ms, Then a request is made once, up to 5 suggestions show, and no request was made at "Ko".
- **AT2** (R1) Given the creator types "Pu" and waits, Then no request is made and no list shows. When they add "n" ("Pun"), Then one request is made after 300 ms.
- **AT3** (R1) Given the creator types keystrokes every 100 ms for 2 seconds, Then only one request is sent, after the last pause.
- **AT4** (R1) Given text containing `@`, `www.`, `http`, 7 or more digits, or a control character, or longer than 60 characters, Then no request is made to our endpoint, and a direct call to the endpoint with such text returns an empty list and makes no Google call.
- **AT5** (R3) Given Google's response contains a street address, a restaurant, a postal code and a neighbourhood, When it is filtered, Then only the neighbourhood reaches the browser. Typing "221B Baker Street" or "560001" shows no suggestions of those types.
- **AT6** (R2, R6) Given Google returns 9 predictions, Then the endpoint returns at most 5, each with only text, secondary text and place ID.
- **AT7** (R4) Given the creator types "Kor" then "Kore", and the response for "Kor" arrives after the response for "Kore", Then the list shows the "Kore" results only; the in-flight "Kor" request is cancelled on the second keystroke.
- **AT8** (R5) Given any suggestion request, Then the Google request body has no location bias or restriction, no coordinates and no client IP header from us, and language is English.
- **AT9** (R7, R27) Given a suggestion request, Then no database row, log line, analytics event or cache entry (`Cache-Control: private, no-store`) contains the text, the suggestions or the place IDs.
- **AT10** (R8, R9, R10, R12) Given the creator picks "Koregaon Park, Pune, Maharashtra, India" (fits in 60), When they press Start, Then the field shows that text, the form posts it with the place ID, the server resolves the area once from the ID, and the session is created with the area.
- **AT11** (R8) Given a suggestion whose full text is 70 characters, Then the field is filled with the main text only; given main text over 60 characters, that suggestion is not shown.
- **AT12** (R9) Given the creator picked a suggestion and then edits the field by one character, When they press Start, Then no place ID is posted and the text path is used.
- **AT13** (R10) Given a forged place ID of a restaurant, When posted, Then create refuses with "That looks like an exact address. Try a neighbourhood or city." and creates no session. Given a malformed place ID, Then it is ignored and the text path runs.
- **AT14** (R11) Given the ID lookup times out at 3 s but the text lookup works, Then the session is created with the text-resolved area. Given both fail, Then a curated session is created with no area, as today.
- **AT15** (R12) Given the creator types "Pu" (2 characters) and presses Start with no suggestion, Then the existing text path runs; given 1 character or 61 characters, Then the existing validation message shows.
- **AT16** (R14) Given no `GOOGLE_PLACES_API_KEY`, When the creator types "Kore", Then no list, no error and no spinner show, and typing then Start creates a curated session as today.
- **AT17** (R14) Given Google returns 429 (quota), 403, 500, invalid JSON or no answer for 3 s, Then the endpoint returns an empty list, and the form stays usable with no visible error. Session creation still works.
- **AT18** (R15) Given 3 consecutive failures on one page load, Then no further suggestion requests are made until reload.
- **AT19** (R16) Given JavaScript is disabled, Then the field submits typed text and Start works.
- **AT20** (R17) Given the list is open, Then Down and Up move the active option and wrap, `aria-activedescendant` follows, Enter on an active option selects it without submitting, Enter with no active option submits the typed text, Escape closes the list and keeps the text, Tab closes the list and moves to Start without selecting, and focus never leaves the input.
- **AT21** (R17, R18, R19) Given a screen reader, Then the input is announced as a combobox with expanded state, options as options with selected state, and "N suggestions available" is announced when the list changes. Failures announce nothing.
- **AT22** (R19, R20) Given light and dark themes and `prefers-reduced-motion`, Then each option is at least 48 px high, the active option shows a marker and a background, the global focus ring is used on the input, and `design-system-scan.test.ts` and `design-tokens.test.ts` pass with the new component.
- **AT23** (R21) Given suggestions are visible, Then the Google Maps logo shows at the bottom of the dropdown and suggestions text is unedited. Given the list is empty, closed or failed, Then no logo shows.
- **AT24** (R22) Given the create form, Then the help text discloses that typed text is sent to Google to suggest places.
- **AT25** (R23) Given a request with a cross-site `Sec-Fetch-Site` or a foreign `Origin`, Then the endpoint returns an empty list and makes no Google call. Given a same-origin request with no cookie, Then it works.
- **AT26** (R24) Given 15 suggestion requests on one page load, Then the 16th is not sent and the field behaves as plain text.
- **AT27** (R25) Given the Autocomplete daily quota is exhausted, Then suggestions are empty for everyone and `createSession` still resolves areas (Text Search quota is separate). Manual check: the quota is configured in Google Cloud before deploy.
- **AT28** (R26) Given the production bundle and network log, Then the browser contacts only our origin for suggestions, the key appears in no response, URL or client bundle, and `GOOGLE_PLACES_API_KEY` is still read only in `src/lib/places/server.ts`.
- **AT29** (R13) Given a session created from a picked suggestion, Then `area_text` equals the field text at submit and is deleted with the session.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1, AT2, AT3, AT4 |
| R2 | AT1, AT6 |
| R3 | AT5 |
| R4 | AT7 |
| R5 | AT8 |
| R6 | AT6 |
| R7 | AT9 |
| R8 | AT1, AT10, AT11 |
| R9 | AT10, AT12 |
| R10 | AT10, AT13 |
| R11 | AT13, AT14 |
| R12 | AT10, AT15 |
| R13 | AT29 |
| R14 | AT16, AT17 |
| R15 | AT18 |
| R16 | AT19 |
| R17 | AT20, AT21 |
| R18 | AT21 |
| R19 | AT21, AT22 |
| R20 | AT22 |
| R21 | AT23 |
| R22 | AT24 |
| R23 | AT4, AT25 |
| R24 | AT26 |
| R25 | AT27 |
| R26 | AT28 |
| R27 | AT9 |

## Proposed copy
- Help text under "Where?" (replaces "A city or neighbourhood, not your address."): "A city or neighbourhood, not your address. As you type, we send it to Google to suggest places."
- Live region: "5 suggestions available" / "1 suggestion available" / "No suggestions".
- No error copy for suggestion failures (R14).

## Verify before building
To be checked against Google's current docs by the senior-developer or the user, as in real-places R41:
1. Which type filters Autocomplete (New) accepts (includedPrimaryTypes has a 5-type limit and cannot mix collections), and whether the server-side filter in R3 is enough on its own.
2. Place Details field mask and SKU for resolving an ID to `id,types,viewport` (R10), and whether using Text Search with the ID's text is cheaper.
3. Autocomplete billing without a session token (per request) and the estimated cost per created session (about 3 to 5 requests).
4. Maps Service Specific Terms on storing Autocomplete prediction text (open question 1) and the attribution rule for suggestions shown without a map (R21).
5. That Vercel Web Analytics does not record fetch URLs (principle 7).

## Assumptions
- **Assumption A1:** No Autocomplete session token. Each request is billed on its own. Simpler, and avoids a client-generated identifier linking one person's requests. (Question 3.)
- **Assumption A2:** The endpoint is a GET Route Handler (like `card` and `photo`), not a Server Action, because actions run one at a time and cannot be cancelled when text changes.
- **Assumption A3:** A new combobox component is built from existing tokens and the existing `TextInput` look; the design-system snapshot has no combobox, and this does not change tokens. If the user wants it in the snapshot first, that is a separate design step.
- **Assumption A4:** "Swipe again" is unchanged: it reuses the stored area and has no field.
- **Assumption A5:** Daily Autocomplete quota suggested at 1,000 requests (about 200 to 300 sessions' typing). The user sets the real number in Google Cloud. (Question 5.)
- **Assumption A6:** English-only suggestions and no location bias, so results are not tailored to where the creator is. Worldwide ambiguity ("Springfield") shows several secondary-text variants; the creator picks.

## Open questions
1. **Storing picked suggestion text (conflicts with principle 5, "Google place content is never stored").** The area text stored for 7 days would be Google's suggestion text. Options: (a) store the picked text, record it as a new accepted ToS risk and edit CLAUDE.md (recommended: simplest, area text is already stored and shown today, and the user accepted similar risks); (b) store only the place ID and fetch the area name fresh on each view that shows it (compliant, but adds a Google call and a failure state per view); (c) store only what the creator typed ("kore"), which can look wrong to the other person.
2. **Abuse protection for an unauthenticated endpoint.** Options: (a) Google daily quota, same-origin check, client caps, 3-character minimum (recommended: no new infra, no personal data); (b) (a) plus a Vercel Firewall rate-limit rule per IP, set by hand in the dashboard (no IP in our storage; check the Hobby plan allows it); (c) our own counter in the database keyed by IP hash (not recommended: stores a personal-data derivative, against principle 1).
3. **Autocomplete session tokens.** Options: (a) none, pay per request (recommended: simpler, no identifier); (b) a session token per focus, closed by a Place Details call on selection (cheaper if Google's pricing favours it, but a client-generated ID reaches Google and more code).
4. **How selection is resolved at Start.** Options: (a) pass the place ID, re-validate server-side with one Place Details call, fall back to the text lookup on failure (recommended: exact, handles ambiguous names); (b) ignore the ID and re-run the text lookup on the picked text (no new Google call type, but "Springfield, IL, USA" could still resolve differently and costs a Text Search instead).
5. **Disclosure and quota number.** Options: (a) put the "we send it to Google as you type" line in the help text now and set the Autocomplete quota to 1,000 per day (recommended); (b) leave the notice entirely to the launch-blocker spec; (c) (a) with a different quota number.

## History
- 2026-11-21 draft written
