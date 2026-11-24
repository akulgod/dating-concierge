# Planner: turn the matches into a plan

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: planner
Build order: 3 of 10 (GitHub issue #15)
Depends on: plan-setup (build order 1, GitHub #13: occasion and time window stored on the session, `src/lib/core/setup.ts`; groups of 1 to 6 and the 70% match rule); real-places (results screen, place rows, Place Details fetched on every view, `src/lib/places/details.ts`); core-loop, async-swipe, live-match. my-interests (build order 2, GitHub #14) is **not used** (D2). Context only, not specced here: build order 8 (group step / saved group profiles).

## Summary
Once everyone has finished swiping, results open with **Your plan**: the group's matches laid out as an evening.
- **Sessions with a time window:** the window is split into 1 to 4 blocks of about 90 minutes, back to back (e.g. 7 PM Dinner, 8:30 PM Something fun, 10 PM Drinks, 11:30 PM Late-night drinks). Each block holds one match, or shows **Free time** when no match fits.
- **Google place matches** go into a block only if the place is open for the whole block on the day the plan is for, checked against its current opening hours. The hours come from the same Place Details fetch that results already make on every view, and are never stored.
- **"Not sure yet" sessions** get an untimed order following an evening shape (Dinner, then something fun, then drinks) with no times and no hours check.

Matches that don't fit stay listed below the plan. The plan is worked out on each view by fixed rules, from the time window, the matches, each card's fixed role and, for places, that view's opening hours. It never uses like counts, who liked what, picks, free text or account data. Nothing new is stored, and no request is added. The Details field mask grows for results rows only; whether that changes the price is a check before building (V1).

The issue is several features. This is the first shippable slice. Account interests, group profiles (build order 8), per-occasion templates, editing and sharing the plan are under *Later*.

## Problem & users
- **Creator:** set an occasion and a time window ("Night out, 7 PM – 1 AM") and got, say, 4 matches. Today results are a flat list; the group still has to work out what comes first, when, and whether the places are even open then.
- **Guest:** same as the creator; sees the plan built by the same rules. Wants a "no" to stay private, as today.
- **Solo creator (N = 1):** their own likes, turned into a plan.
- **Visitor:** sees nothing new. Join, full, expired and not-found screens are unchanged.
- **Account holder:** no change. My interests are not read (D2).

What goes wrong today: the time window from plan-setup is shown in the summary line and does nothing else (plan-setup R9). Matches don't become an evening, and nothing tells people that a matched museum is closed at 10 PM.

## Scope
**In scope**
- A "Your plan" section on the results screen (D1, D7).
- Timed plans for sessions with a time window: fixed block count and lengths (D3), Free time blocks (D5).
- Untimed plans for "Not sure yet" sessions (D3).
- A fixed role for every curated activity and every place kind (*Fixed rules*).
- An opening-hours check for Google place matches in timed plans, from that view's Place Details fetch (D6).
- Remaining matches listed below the plan, as today.
- Pairs, groups of 3 to 6 and solo; places sessions (built pool) and curated sessions (including round 2 and after a places fallback).

**Out of scope** (this feature)
- My interests or any account data in a session (D2).
- Using individual picks, free text, the model-written query, like counts or who liked what (R6).
- Any new OpenAI or Google request, and any change to swipe-screen or Try again fetches (R18, R19).
- Storing the plan, opening hours or anything derived from them (R22).
- Showing opening hours, "open now", or why a place wasn't placed.
- Hours for curated cards (they have none) and for untimed plans.
- Editing, reordering, swapping or re-rolling blocks.
- Sharing or exporting the plan, or putting it in the nudge message.
- Travel time, distance, booking.
- Filling a block with something that isn't a match (near-misses, unswiped cards, extra Google results).
- Per-occasion block templates.
- A calendar date in setup (plan-setup D14 stays: no date).
- Group step / saved group profiles (build order 8).
- Plans for sessions created before plan-setup (A1).

**Later**
- Account My interests as a planner input, if a spec justifies linking an account to a session.
- Group profiles feeding the planner (build order 8).
- Block lengths and roles per occasion (e.g. Family time without drinks).
- A date or day question in setup, so hours are checked for the day the group means (Q1).
- Showing a place's hours or an "open until" line on its row.
- Swapping a block's match; "pick one for us".
- Sharing the plan; saved plans (My Plans).

## User stories
- As a creator who set "Night out, 7 PM – 1 AM", I want our matches laid out as dinner, then something fun, then drinks, so that we have an evening, not a list.
- As a group, I don't want the plan to send us to a bar at 10 PM that closes at 9.
- As a guest, I want the plan without anyone learning what I passed on.
- As a creator who chose "Not sure yet", I still want a sensible order for our matches.
- As anyone, I want to still see every match, including those that didn't fit.

## Decisions (user, 2026-11-24)
- **D1 Placement:** on the results screen, built from the matches. No new step in the loop.
- **D2 Interests:** the session's matches only. My interests stays out of sessions; principle 1's accounts exception, accounts R3 and my-interests D1 are unchanged.
- **D3 Split:** one rule for every window: blocks of about 90 minutes, 1 to 4 of them, labels by clock time. With no time window ("Not sure yet"), an order without times, following an evening shape.
- **D4 Fill:** whatever the session has (built places pool or curated cards), matches only; the 70% match rule settles disagreements.
- **D5 Fewer matches than blocks:** keep the blocks and show empty ones as "Free time". The block count no longer depends on the number of matches.
- **D6 Late blocks:** check real opening hours for Google place matches; curated cards get no hours check.
- **D7 Design:** existing match rows with a time-and-label line above each; no new design-snapshot component.

## Requirements

**When a plan shows**
- **R1** The results screen must show a "Your plan" section when all of these hold:
  - results are showing (everyone has finished, as today);
  - there is at least one match (solo: at least one like);
  - the session was created with setup answers (it has an occasion);
  - at least one block or step holds a match (R9, R13).
  It is a **timed plan** if the session has a time window and an **untimed plan** if the creator chose "Not sure yet". It sits above the remaining matches, under the existing results heading.
- **R2** In every other case the results screen is exactly today's, with no plan section and no mention of a plan:
  - sessions created before plan-setup (no occasion, A1);
  - results with only near-misses;
  - results with nothing liked;
  - a timed plan in which every block would be Free time (R9).
- **R3** The plan is shown only on the results screen, only to the session's participants. No other screen (join, full, expired, not-found, picks, waiting, places waiting, swipe, done, live-match pop-up) shows a plan or anything derived from it.

**Timed plan: blocks**
- **R4** A timed plan has `clamp(floor(L / 90), 1, 4)` blocks, where L is the window length in minutes (60 to 720, plan-setup R5): 1 block for 60–150, 2 for 180–240, 3 for 270–330, 4 for 360–720. The count doesn't depend on the matches (D5).
- **R5** Blocks run back to back from the window's start to its end with no gaps. Each block is a whole number of 30-minute steps. The steps are shared as evenly as possible, with any extra going to the earliest blocks (e.g. 5 hours in 3 blocks: 2 h, 1.5 h, 1.5 h). A window that crosses midnight is one continuous span.

**Timed plan: filling**
- **R6** The plan is computed only from:
  - the time window;
  - the matches in results order;
  - each match's fixed role (*Fixed rules*);
  - for each place match, the opening-hours result of this view's details fetch (R15 to R17);
  - the plan day (R14).
  It must not use like counts, whether a match was unanimous, who liked or passed, anyone's picks, free text or query, swipe times, rounds, or any account data. Two views with identical inputs produce identical plans, whatever the swipes behind the matches.
- **R7** Blocks are filled in **passes** (*Fixed rules*, *Role preference*):
  - Pass k (k = 1 to 4) goes through the still-empty blocks in time order. Each block takes the first unused match, in results order, whose role is the block's k-th preferred role and that **fits** the block (R8).
  - Each match fills at most one block.
  - A plan holds at most one *meal* match.
  - Matches never placed go to "Also a match" (R11).
- **R8** A match **fits** a block when:
  - it's a curated card (always fits);
  - it's a place whose opening hours are unknown for this view (R17);
  - it's a place that is open from the block's start until its end on the plan day (R16).
- **R9** A block that holds no match after all 4 passes is a **Free time** block. It shows its time line with the label "Free time" and a fixed sub-line (*Proposed copy*), and no row. If every block is Free time, there is no plan (R2) and results look exactly like today's.
- **R10** Each filled block shows a time line (start – end, in the summary line's 12-hour format, then a label from its role and start time, *Fixed rules*) above the existing match row: the curated activity row, or the place row with photo, name, area, rating, price, Maps link and attribution (D7).
- **R11** Matches not placed are listed below the plan under "Also a match", in results order, as rows identical to today's. If every match is placed, that heading and list are absent. Every match appears exactly once on the screen.

**Untimed plan ("Not sure yet")**
- **R12** An untimed plan uses the same rules (R4 to R8) on a nominal evening of 7 PM – 1 AM (4 blocks), with every match treated as fitting: no hours check, and no hours fields requested (R15).
- **R13** It then drops the empty steps and shows the rest as a numbered order (1, 2, 3, 4) with labels and no times, and no Free time steps. It has 1 to 4 steps: at least 1 because there is at least one match and pass 4 accepts any role. Unplaced matches go to "Also a match" (R11). It carries its own note (*Proposed copy*).

**Opening hours (timed plans, place matches only, D6)**
- **R14** **Plan day.** The plan is for the next occurrence of the time window that hasn't ended yet, in the area's local time, at the moment of the view:
  - if the window is still in progress (including the part after midnight of last night's window), that occurrence;
  - otherwise, if today's occurrence hasn't ended, today's;
  - otherwise, tomorrow's.
  The plan day is the date that occurrence starts on.
  - Local time is the server's clock at the view, shifted by the UTC offset returned by the first place match, in results order, whose details fetch returned one. The plan day is worked out once per view.
  - If no place match returned an offset, every place's hours count as unknown for this view (R17).
  - The plan names the plan day's weekday (*Proposed copy*) only when at least one place's hours were actually checked.
- **R15** **What's fetched.** In a session that shows a timed plan, the results-screen details fetch for each place match also requests the place's current opening hours and UTC offset. It is the same single request per match row per results load (real-places R40, R45), with two more fields (V1). Nothing else changes:
  - the swipe screen, the card route, Try again and near-miss rows keep today's field mask;
  - curated sessions, untimed plans and results with no match request no hours.
- **R16** **Open for a block.** A place is open for a block when one opening period on the plan day (or carrying over from the day before) covers the block from its start to its end:
  - closing exactly at the block's end counts as open;
  - opening exactly at its start counts as open;
  - a period that crosses midnight is followed into the next day;
  - a place shown as open 24 hours is open for every block.
  A place that is closed for any part of a block doesn't fit that block, but may fit another one.
- **R17** **Unknown hours.** A place's hours count as unknown, and it fits every block (R8), when any of these holds:
  - its details fetch failed (and it shows today's couldn't-load row, real-places R46);
  - Google returned no current opening hours for it;
  - the hours can't be read;
  - no plan day could be set (R14).
  Unknown hours are never treated as closed and are never shown as "open".
- **R18** The hours and offset are used only to place blocks in that response. They are never stored, cached, logged, sent to the browser, put in page HTML or a client payload, or shown. The browser sees only the resulting placement and, where R14 allows, the weekday (principle 5, real-places R29, R45).
- **R19** Try again on a planned place row reloads that row as today (today's field mask, card route). It doesn't recompute or change the plan; the plan changes only on a new results load.

**Consistency, privacy, data**
- **R20** Within one view the plan is deterministic (R6). Different participants, or the same participant on reload, see the same plan unless a place's hours result or the plan day differs between their views (Q2). Differences never come from, and never reveal, anything about swipes.
- **R21** The plan section never shows a count of people, a like count, "everyone", a mark for unanimous matches, or anything about individual swipes. Group results headings stay as today (plan-setup R20).
- **R22** The plan, its blocks, its times, the plan day and any hours are never stored, logged, put in a URL, page title, metadata, link-preview tag, share or nudge message, or sent to analytics. No new `logEvent` names are added. A failed details fetch is logged as today (`places_details_failed`) and nothing more.
- **R23** The plan makes no OpenAI request and no Google request beyond today's results-row details fetches (R15). Photos are requested only for match rows, as today.

**Compatibility and accessibility**
- **R24** Pairs keep live match unchanged; groups and solo sessions are unchanged apart from the plan section. Swipe again, the nudge, near-misses and the zero-match flows behave exactly as today.
- **R25** In a curated session whose matches come from round 2 (the async-swipe swap round), the plan uses the final matches shown in results.
- **R26** The plan section is an ordered list in time (or step) order. Each item's time or step number and its label are read before its row. It uses design-system tokens and existing components only (D7).

## Fixed rules

**Roles** (one per card, never changes):
| Role | Curated activities (slug) | Place kinds |
|------|---------------------------|-------------|
| meal | `new-restaurant`, `street-food`, `cooking-together` | restaurant |
| drinks | `cocktail-bar` | bar |
| treat | `coffee-walk`, `dessert-run` | cafe |
| activity | every other active catalogue activity (19 of the 25 today) | bowling_alley, arcade, escape_room, park, museum |

A catalogue activity added later has the role *activity* unless the spec that adds it says otherwise.

**Block count** (R4):
| L (min) | 60–150 | 180–240 | 270–330 | 360–720 |
|---------|--------|---------|---------|---------|
| blocks  | 1 | 2 | 3 | 4 |

**Role preference** by block start time (local clock, as stored; pass k uses the k-th entry):
| Block starts | 1st | 2nd | 3rd | 4th |
|--------------|-----|-----|-----|-----|
| 05:00–11:29 | meal | treat | activity | drinks |
| 11:30–13:59 | meal | activity | treat | drinks |
| 14:00–17:29 | activity | treat | meal | drinks |
| 17:30–20:59 | meal | activity | drinks | treat |
| 21:00–04:59 | drinks | activity | meal | treat |

**Block labels** (role + start time; untimed plans use the nominal 7 PM – 1 AM times):
| Role | Label |
|------|-------|
| meal | 05:00–11:29 "Brunch"; 11:30–16:59 "Lunch"; 17:00–22:29 "Dinner"; 22:30–04:59 "Late-night bite" |
| drinks | 22:30–04:59 "Late-night drinks"; otherwise "Drinks" |
| treat | "Coffee & sweets" |
| activity | "Something fun" |
| (empty) | "Free time" (timed plans only) |

**Worked examples** (no hours constraints unless stated):
- Dinner and a bit, 7 PM – 10 PM, matches restaurant, bowling, bar: 7:00 – 8:30 Dinner (restaurant), 8:30 – 10:00 Something fun (bowling). Bar under "Also a match".
- Night out, 7 PM – 1 AM, matches restaurant, arcade, bar, bar: 7:00 Dinner, 8:30 Something fun, 10:00 Drinks, 11:30 Late-night drinks.
- Night out, only a bar matched: 7:00 Free time, 8:30 Free time, 10:00 Drinks, 11:30 Free time.
- Night out, 2 restaurants: 7:00 Dinner (first restaurant), then 3 Free time blocks; the second restaurant under "Also a match".
- Night out, restaurant, museum (closes 6 PM), bar (opens 9 PM): 7:00 Dinner, 8:30 Free time (the museum is closed), 10:00 Drinks, 11:30 Free time. Museum under "Also a match".
- Brunch o'clock, 11 AM – 2 PM, cafe, museum: 11:00 – 12:30 Coffee & sweets, 12:30 – 2:00 Something fun.
- Not sure yet, bar, bowling, cafe: on the nominal 7 PM – 1 AM evening, pass 1 puts the bar at 10:00, pass 2 puts the bowling at 7:00 and pass 4 puts the cafe at 8:30. Shown untimed, in that order: 1 Something fun (bowling), 2 Coffee & sweets (cafe), 3 Drinks (bar).

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Time window (existing) | creator, setup | participants (summary line; now also block times) | deleted with the session (plan-setup R42) |
| Matches (existing) | derived from everyone's swipes | participants, on results | deleted with the session |
| Opening hours and UTC offset of place matches | Google Place Details, fetched on each results view | server memory for that response only; nobody sees them | never stored or cached (R18) |
| The plan (blocks, times, labels, plan day's weekday) | computed on each results view | participants, on results | never stored (R22) |
| Place details in rows (existing) | Google, fetched on view | participants | never stored (real-places R29, R45) |

Not collected or used: account data, My interests, picks, free text, queries, like counts, location beyond the typed area, a calendar date.

## Privacy & safety review
1. **No personal data:** complies. Nothing new is collected or stored. Opening hours are business data, not personal data. My interests and accounts are not read (D2, R6), so principle 1's accounts exception stays as is.
2. **Nobody sees anyone else's individual swipes:** complies.
   - The plan uses only matches, fixed roles, place hours and the clock, never counts or who liked (R6, R21).
   - A match placed first, or left in "Also a match", reveals nothing about how many liked it.
   - Plans may differ between viewers only because of hours fetch results or the plan day (R20), never because of swipes.
   - In groups of 4 to 6 a planned block can include someone's pass, as any match can, and nobody learns who.
3. **Results only after everyone finishes:** complies. The plan shows only on results (R1, R3). The live match, round 2 and group counts exceptions are unchanged (R24).
4. **Unguessable links, fixed session size:** complies; nothing changes for joining. Visitors see no plan (R3).
5. **Short retention:** complies. Nothing is stored (R22). The hours follow principle 5's Google rule: Place Details are "fetched fresh on every view" and Google place content is never stored. Hours and offset are used for one response and discarded (R18). Google's own retention of request data (the known §4.4(a) exception) is unchanged, since the requests are the same ones made today. That the fields are allowed for this use, and not cached, is item V3 to verify.
6. **Server-only data access:** complies. The hours come from the server's existing results fetch. The browser receives no hours and makes no Google request (R18, R23).
7. **Cookieless, URL-masked analytics:** complies; no events, props or URLs are added (R22).

Abuse scenarios considered:
- **Stalking or locating someone:** the plan combines place names, block times and a weekday ("Saturday, 10 PM, bar X"). That says more exactly where and when the group may be than today's area, window and match list.
  - Only participants see it, it holds no date beyond the weekday, it can't be shared from the app, and it's never stored (R3, R22).
  - Someone who joined through a forwarded link (a risk plan-setup accepted) sees it too, and screenshots can't be prevented.
  - Flagged as a conflict below; no principle is weakened.
- **Inferring individual swipes:** prevented by R6. Identical matches and hours give identical plans whatever the swipes. Ordering by like count would break principle 2, and AT13 tests for it.
- **Pressure or retaliation:** nobody is singled out, and a "no" stays as private as today. The notes (R13, *Proposed copy*) present the plan as a suggestion.
- **Catfishing and fake profiles:** don't apply; there are no profiles.
- **Sharing someone's data without consent:** no personal data is involved, and account interests are not used.
- **Unsafe or useless suggestions:** places that are closed are not placed (R16). Curated cards and places with unknown hours aren't checked (R17). The note says hours can change.

## Acceptance tests
**Timed plan: happy path**
- **AT1** (R1, R4, R5, R7, R10) Given a pair session "Dinner and a bit" (7 PM – 10 PM) with matches restaurant, bowling, bar in results order, all open all evening, When results show, Then the plan is 7 PM – 8:30 PM Dinner (restaurant) and 8:30 PM – 10 PM Something fun (bowling), each above today's place row.
- **AT2** (R11) Given AT1, Then the bar is under "Also a match" and nowhere else; every match appears exactly once on the screen.
- **AT3** (R4, R5, R7) Given a group of 4, "Night out" (7 PM – 1 AM), matches restaurant, arcade, bar, bar, all open, Then the plan is 7:00 Dinner, 8:30 Something fun, 10:00 Drinks, 11:30 PM – 1 AM Late-night drinks, with no "Also a match".
- **AT4** (R1, R7) Given a solo session with a custom window 2 PM – 5 PM and liked museum and cafe (both open), Then the plan is 2:00 – 3:30 Something fun (museum), 3:30 – 5:00 Coffee & sweets (cafe).
- **AT5** (R1, R25) Given a curated pair session (places fallback) with a window, zero round-1 matches and two round-2 matches, Then the plan is built from those two, with no hours check and no hours requested.

**Blocks and Free time**
- **AT6** (R4) Given windows of 60, 150, 180, 240, 270, 330, 360 and 720 minutes, Then timed plans have 1, 1, 2, 2, 3, 3, 4 and 4 blocks, whatever the number of matches.
- **AT7** (R5) Given a 5-hour window 6 PM – 11 PM, Then the blocks are 6:00–8:00, 8:00–9:30 and 9:30–11:00. Given "What's a curfew?" (9 PM – 3 AM), Then the blocks start at 9 PM, 10:30 PM, 12 AM and 1:30 AM, and the last ends at 3 AM.
- **AT8** (R7, R9) Given "Night out" with a single bar matched, Then the plan is 7:00 Free time, 8:30 Free time, 10:00 Drinks, 11:30 Free time, and each Free time block shows its time, "Free time" and the sub-line, with no row.
- **AT9** (R7, R9, R11) Given "Night out" with two restaurants matched, Then 7:00 is Dinner (the first restaurant in results order), the other three blocks are Free time, and the second restaurant is under "Also a match".
- **AT10** (R7) Pass-order cases, each a separate single-block plan (window of 60 to 150 minutes) starting at the time given:
  - Plans at 11:00 and 11:30, with a cafe and a restaurant matched: both take the restaurant, labelled "Brunch" and "Lunch".
  - Plans at 13:30 and 14:00, restaurant and bowling: the first takes the restaurant, the second the bowling.
  - Plans at 17:00 and 17:30, bowling and restaurant: 17:00 takes the bowling, 17:30 the restaurant ("Dinner").
  - Plans at 20:30 and 21:00, arcade and bar: 20:30 takes the arcade, 21:00 the bar ("Drinks").
  - A bar at 22:00 and at 22:30 is labelled "Drinks" and "Late-night drinks"; a restaurant at 22:00 and at 22:30 is labelled "Dinner" and "Late-night bite".
- **AT11** (R7) Given two matches of a block's preferred role, Then the earlier one in results order fills it. Given a curated activity not in the meal, drinks or treat lists, Then it's treated as *activity*.
- **AT12** (R2, R9) Given a timed places session whose only match is a museum that is closed for every block, Then results are exactly today's (no plan section) and the museum is listed as a match.

**Opening hours**
- **AT13** (R6, R21) Given two groups of 5 with the same window, the same matches in the same order and the same hours fixtures, one where every match was unanimous and one where each match had exactly one pass, Then the plans are identical, and neither shows counts, "everyone" or a unanimity mark.
- **AT14** (R8, R16) Given a bar block 10:00 PM – 11:30 PM and a fixture bar:
  - closing at 11:30 PM: it fits; closing at 11:00 PM: it doesn't;
  - opening at 10:00 PM: it fits; opening at 10:30 PM: it doesn't.
- **AT15** (R16) Given a block 11:30 PM – 1 AM and a bar open 6 PM – 2 AM (one period crossing midnight), Then it fits. Given a bar open 6 PM – 12 AM and again 12 AM – 2 AM as two periods, Then it fits. Given a place shown as open 24 hours, Then it fits every block.
- **AT16** (R8, R16) Given "Night out" with restaurant, museum (closes 6 PM) and bar (opens 9 PM), Then the plan is 7:00 Dinner, 8:30 Free time, 10:00 Drinks, 11:30 Free time, with the museum under "Also a match". No screen says why the museum wasn't placed.
- **AT17** (R14) Plan day, area at UTC+5:30 (from the first place match's offset), "Dinner and a bit" 7 PM – 10 PM:
  - a view at 9:59 PM local on Friday plans for Friday;
  - a view at 10:00 PM local plans for Saturday.
  For "Night out" (7 PM – 1 AM):
  - a view at 12:30 AM local on Saturday plans for Friday (the window in progress);
  - a view at 1:00 AM local plans for Saturday.
  In each case the note names that weekday.
- **AT18** (R14) Given a place's hours that differ by weekday (closed Mondays), When the plan day is a Monday, Then it doesn't fit any block; When it's a Tuesday, Then it fits.
- **AT19** (R17) Each of these counts as unknown hours, so the place fits every block:
  - a details fetch that fails (the row shows today's couldn't-load state and keeps its block and label);
  - a response with no current opening hours;
  - unreadable hours.
- **AT20** (R14, R17) Given every place match's fetch failing or returning no offset, Then all hours count as unknown, the plan is built without hours, and the note doesn't name a weekday.
- **AT21** (R15, R23) Request checks:
  - A timed places session with 3 matches, one results load: exactly 3 Place Details requests, each with today's fields plus current opening hours and UTC offset; photos only for those match rows; no OpenAI request.
  - A swipe-screen load, a card-route fetch and a Try again: today's field mask, no hours.
  - An untimed places session, a curated session, and a places session with only near-misses: no hours fields requested.
- **AT22** (R18) Given a timed plan built with hours, When the HTML, the RSC/client payload, server logs, the database and analytics are inspected, Then no opening hours, periods or UTC offset appear anywhere; only the placement and the weekday are visible.
- **AT23** (R19) Given a planned place row in the couldn't-load state, When Try again succeeds, Then the row shows the place, the plan's blocks are unchanged, and the card route's request has no hours fields.
- **AT24** (R20) Given two participants of one session viewing results at the same moment with identical hours fixtures, Then the plans are identical. Given one participant's fetch for the bar fails (unknown hours) while the other's says it's closed at 10 PM, Then their plans may differ only in that bar's placement; a source test confirms the plan function takes no swipe, count or participant input.

**Untimed plan**
- **AT25** (R12, R13) Given "Not sure yet" with matches bar, bowling, cafe, Then the plan is a numbered order: 1 Something fun (bowling), 2 Coffee & sweets (cafe), 3 Drinks (bar), with no times, no Free time and the untimed note; no hours are requested.
- **AT26** (R13) Given "Not sure yet" with 6 matches including 2 restaurants, Then the order has exactly 4 steps with at most one meal, and the remaining 2 matches are under "Also a match". Given a single match, Then the order has 1 step.

**When no plan shows**
- **AT27** (R2, A1) Given a session created before plan-setup (no occasion) with 3 matches, Then results are identical to today's.
- **AT28** (R2) Given a session with a window and only near-misses, Then today's near-miss screen shows with no plan. Given a solo session with zero likes, Then today's solo empty copy shows.

**Access control and visibility**
- **AT29** (R3) Given a session with a window, Then no plan copy, block time or weekday appears:
  - for a visitor on the join screen, or on the full, expired and not-found screens;
  - for a participant on the picks, waiting, places waiting, swipe or done screen, or in the live-match pop-up.
- **AT30** (R3) Given a group of 4 where 3 have finished, When any of the 3 loads the done screen, Then no plan is shown; When the 4th finishes, Then all 4 see the plan on results.
- **AT31** (R6, D2) Given a creator signed in with saved My interests and an identical session created signed out, with the same window, matches and hours fixtures, Then the plans are identical; the accounts-separation test still passes and planner code doesn't import `src/lib/auth` or read interests.

**Data, compatibility, accessibility**
- **AT32** (R22) Given a session with a plan, When the database, server logs, analytics payloads, page title and metadata, share and nudge texts and every URL are inspected, Then none contains the plan, a block label, a block time or the weekday (beyond the existing summary line), and no new `logEvent` name exists.
- **AT33** (R24) Given a pair session, When the second person likes a card the first already liked, Then live match pops up exactly as today. Swipe again from results with a plan opens the pre-filled setup as today.
- **AT34** (R26) Given a timed and an untimed plan, When read with a screen reader, Then each is an ordered list and each item reads time (or step number) and label before its row; the design-system scan and client-handlers tests pass.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1  | AT1, AT4, AT5 |
| R2  | AT12, AT27, AT28 |
| R3  | AT29, AT30 |
| R4  | AT1, AT3, AT6 |
| R5  | AT1, AT3, AT7 |
| R6  | AT13, AT24, AT31 |
| R7  | AT1, AT3, AT4, AT8, AT9, AT10, AT11 |
| R8  | AT14, AT16, AT19 |
| R9  | AT8, AT9, AT12 |
| R10 | AT1 |
| R11 | AT2, AT9 |
| R12 | AT25 |
| R13 | AT25, AT26 |
| R14 | AT17, AT18, AT20 |
| R15 | AT21 |
| R16 | AT14, AT15, AT16, AT18 |
| R17 | AT19, AT20 |
| R18 | AT22 |
| R19 | AT23 |
| R20 | AT24 |
| R21 | AT13 |
| R22 | AT32 |
| R23 | AT21 |
| R24 | AT33 |
| R25 | AT5 |
| R26 | AT34 |

## Verify before building (first plan task; any conflict sends the spec back)
- **V1 Field names and price tier.** Today's mask (`DETAILS_FIELD_MASK` in `src/lib/places/details.ts`) is `id,displayName,addressComponents,rating,userRatingCount,priceLevel,priceRange,photos`. Real-places T01b recorded that it bills as **Place Details Enterprise** ($20.00 per 1,000 global, 1,000 free a month, checked 2026-11-16), because rating and price are Enterprise fields. Proposed addition: `currentOpeningHours` (with `regularOpeningHours` only if V2 shows it's needed) and `utcOffsetMinutes`.
  - Not verified here: no network access. The expectation is that opening hours are also Enterprise fields, so a request already billed at Enterprise stays at Enterprise and the price per request is unchanged. The first task must confirm this against Google's Places API (New) pricing and field-to-SKU docs and record sources and dates.
  - If either field bills at a higher tier (for example Enterprise + Atmosphere), stop and bring the price to the user.
  - The number of requests is unchanged (R15). The `GetPlace` quota is unaffected.
- **V2 Representation.** How `currentOpeningHours` expresses:
  - periods crossing midnight;
  - open 24 hours;
  - special days and holidays;
  - its date range (does it always cover tomorrow?);
  - places with no hours.
  Also whether `utcOffsetMinutes` reflects daylight saving on the day, and whether `regularOpeningHours` is needed as a fallback.
- **V3 Terms.** Whether using opening hours to arrange or omit places in our UI, without displaying them, is fine under the Google Maps Platform terms and the Places policies (attribution for content used but not shown; ToS 3.2.3). Confirm that using them for one response with no storage meets the no-caching rule. Record it with the other accepted terms items if it's a risk.

## Proposed copy
- Section heading: "Your plan".
- Timed block line: "<start> – <end> · <label>", e.g. "7 PM – 8:30 PM · Dinner".
- Labels: "Brunch", "Lunch", "Dinner", "Late-night bite", "Drinks", "Late-night drinks", "Coffee & sweets", "Something fun", "Free time".
- Free time sub-line: "Nothing you matched fits here. Wander, rest or improvise."
- Timed note, when at least one place's hours were checked: "Opening hours checked for <Weekday>. They can change, so check before you go."
- Timed note otherwise: "Just a suggestion. Check opening times before you go."
- Untimed step line: "<n> · <label>", e.g. "1 · Dinner".
- Untimed note: "No time set, so here's an order to try. Check opening times before you go."
- Remaining matches heading: "Also a match".

## Changes to earlier specs (history lines in the build PR, after approval)
- **real-places R30** ("matches listed in pool order"): in sessions with a plan, planned matches appear in plan order and the rest in pool order (R11).
- **real-places R45** (details fields): for results-screen match rows in sessions with a timed plan, the fetch also requests current opening hours and UTC offset (R15). R40's request counts are unchanged.
- **real-places D6** and its out-of-scope "opening hours": still true for the pool, which isn't filtered by hours. Opening hours are now used for plan placement only (D6 here).
- **plan-setup R9** stays true: the time window still doesn't change any cards. Its out-of-scope line "splitting the time into blocks" is now this spec.
- **CLAUDE.md:**
  - a *Current status* line for the planner;
  - the `src/lib/core/` list gains the planner rules;
  - the Google Places section notes the results-row field mask and the hours rule ("used for one response, never stored or sent to the browser").
  No principle changes.

## Assumptions
- **A1:** Sessions created before plan-setup (no occasion) get no plan, not the untimed order. Plan-setup R35 keeps them as they were. They expire within 7 days of plan-setup's deploy (2026-11-21), so few, if any, will still be alive when this ships.
- **A2:** Untimed plans use the nominal 7 PM – 1 AM evening for roles and labels, and drop empty steps, so labels like "Dinner" and "Late-night drinks" can appear without times.
- **A3:** A place closed for a block isn't marked in "Also a match"; the plan simply doesn't place it. Hours are never shown.
- **A4:** The plan day uses the offset of the first place match that returned one. All places in one area share a time zone in practice; each place's own hours are read in its local time, so the offset is needed only to know today's date and time.

## Open questions
1. **Which day are opening hours checked for?** Setup has no date (plan-setup D14), and sessions live up to 7 days.
   - a. **The next occurrence of the window that hasn't ended, in the area's local time, naming the weekday in the note** (recommended, R14). Right for "tonight" plans, which are the common case, and needs no new question. Wrong if the group means a day later in the week.
   - b. Add a "Which day?" question to setup (today, tomorrow, or one of the next 5 days). Accurate, but it's a setup change (plan-setup D14) and one more tap.
   - c. Today only, even if the window has passed (late-evening views of a brunch plan then check a window that's over). Simpler, often wrong.
   - d. Fit a place if it's open for the block on any day of the week. No day needed, but a place closed tonight can be planned.
2. **Participants can see different plans when their hours fetches differ** (one fails and counts as unknown, or a reload crosses into the next plan day). Is that acceptable?
   - a. **Accept it** (recommended, R20). It's a suggestion, the differences come only from fetch outcomes and the clock, never from swipes, and nothing extra is stored.
   - b. Store the first complete plan's placement (block positions only, no hours) and show it to everyone afterwards. Everyone sees the same plan, but it adds a table and stored data derived from Google content, a terms risk (ToS 3.2.3(b)) to check, and it goes stale if hours change.
   - c. Show no plan for a viewer if any place's hours fetch failed. Plans differ less, but a single failure hides the plan.
3. **What happens to places whose hours are unknown** (no hours from Google, or the fetch failed)?
   - a. **Treat them as fitting every block, with no claim that they're open** (recommended, R17). The plan stays full; the note says to check.
   - b. Treat them as closed. Never plans a place that may be closed, but more Free time, and one failed fetch empties blocks.
   - c. Place them, and add "Hours unknown" under the row. More honest, but a new line on the row and a little more copy.
4. **How much of a block must a place be open for?**
   - a. **The whole block, start to end** (recommended, R16). No "arrive at a bar that's closing".
   - b. Open at the block's start only. More places fit, but a bar closing 15 minutes into a 90-minute block can be planned.
   - c. Open for at least 60 minutes of the block. A middle ground, with one more number to explain.

## History
- 2026-11-24 draft written (issue #15): plan on the results screen from matches only, 1 to 4 blocks capped by matches, fixed roles and labels, nothing stored, no account data; open questions 1–7.
- 2026-11-24 revised with the user's answers (D1–D7):
  - placement on results; matches only; one 90-minute rule; an untimed evening order for "Not sure yet" (A1: pre-plan-setup sessions get none); whatever the session has, with the 70% rule; Free time blocks (block count no longer capped by matches; filled in passes by preference rank; all-Free shows no plan); opening-hours check for place matches from the existing results fetch (plan day, open-for-block rule, unknown hours, never stored; V1–V3 to verify); existing rows with a time line.
  - New open questions 1–4 (plan day, plans differing between viewers, unknown hours, open-for-block).
