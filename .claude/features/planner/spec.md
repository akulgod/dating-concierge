# Planner: turn the matches into a plan

Status: shipped <!-- draft → approved (user only) → building → shipped -->
Slug: planner
Build order: 3 of 10 (GitHub issue #15)
Depends on: plan-setup (build order 1, GitHub #13: occasion and time window stored on the session, `src/lib/core/setup.ts`; groups of 1 to 6 and the 70% match rule; **amended here** by a new "Which day?" step, D8); real-places (results screen, place rows, Place Details fetched on every view, `src/lib/places/details.ts`); core-loop, async-swipe, live-match. my-interests (build order 2, GitHub #14) is **not used** (D2). Context only, not specced here: build order 8 (group step / saved group profiles).

## Summary
Once everyone has finished swiping, results open with **Your plan**: the group's matches laid out as an evening.
- **Sessions with a time window:** the window is split into 1 to 4 blocks of about 90 minutes, back to back (e.g. 7 PM Dinner, 8:30 PM Something fun, 10 PM Drinks, 11:30 PM Late-night drinks). Each block holds one match, or shows **Free time** when no match fits.
- **Google place matches** go into a block only if the place is open for the whole block on the day the creator picked in a new **"Which day?"** setup step (today, tomorrow, one of the next 5 days, or "Not sure yet"; asked only when a time was chosen). The hours come from the same Place Details fetch that results already make on every view, and are never stored. Places with unknown hours fit any block. With "Not sure yet" on Which day?, no day is stored and no hours are checked (D12).
- **Sessions with "Not sure yet" on When** get an untimed order following an evening shape (Dinner, then something fun, then drinks) with no times and no hours check.

Matches that don't fit stay listed below the plan. The plan is worked out on each view by fixed rules, from the time window, the chosen day (if any), the matches, each card's fixed role and, for places, that view's opening hours. It never uses like counts, who liked what, picks, free text or account data. The only new stored data is the chosen day, an optional calendar date kept with the session like the other setup answers, shown in the summary line and deleted with the session. No request is added. The Details field mask grows for results rows only; whether that changes the price is a check before building (V1).

The issue is several features. This is the first shippable slice. Account interests, group profiles (build order 8), per-occasion templates, editing and sharing the plan are under *Later*.

## Problem & users
- **Creator:** set an occasion and a time window ("Night out, 7 PM – 1 AM") and got, say, 4 matches. Today results are a flat list; the group still has to work out what comes first, when, and whether the places are even open then.
- **Guest:** same as the creator; sees the plan built by the same rules. Wants a "no" to stay private, as today.
- **Solo creator (N = 1):** their own likes, turned into a plan.
- **Visitor:** sees nothing new. Join, full, expired and not-found screens are unchanged.
- **Account holder:** no change. My interests are not read (D2).

What goes wrong today: the time window from plan-setup is shown in the summary line and does nothing else (plan-setup R9). Matches don't become an evening, nothing tells people that a matched museum is closed at 10 PM, and the app doesn't know which day the plan is for.

## Scope
**In scope**
- A "Your plan" section on the results screen (D1, D7).
- Timed plans for sessions with a time window: fixed block count and lengths (D3), Free time blocks (D5).
- Untimed plans for sessions with "Not sure yet" on When (D3).
- A fixed role for every curated activity and every place kind (*Fixed rules*).
- An opening-hours check for Google place matches in timed plans, for the chosen day, from that view's Place Details fetch (D6, D8).
- A "Which day?" setup step after When, for sessions with a time window, with a "Not sure yet" tile; a chosen day is stored and shown in the summary line (D8, D12; amends plan-setup).
- Remaining matches listed below the plan, as today.
- Pairs, groups of 3 to 6 and solo; places sessions (built pool) and curated sessions (including round 2 and after a places fallback).

**Out of scope** (this feature)
- My interests or any account data in a session (D2).
- Using individual picks, free text, the model-written query, like counts or who liked what (R6).
- Any new OpenAI or Google request, and any change to swipe-screen or Try again fetches (R18, R19).
- Storing the plan, opening hours or anything derived from them (R22).
- Showing opening hours, "open now", or why a place wasn't placed.
- Hours for curated cards (they have none) and for untimed plans.
- Editing, reordering or re-rolling blocks. (Swapping a block's match: plan-swap spec.)
- Sharing or exporting the plan, or putting it in the nudge message.
- Travel time, distance, booking.
- Filling a block with something that isn't a match (near-misses, unswiped cards, extra Google results).
- Per-occasion block templates.
- A day for sessions with no time window; a guessed or default day when the creator chose "Not sure yet" on Which day?; any day beyond today + 6; a year; time-zone conversion of the day.
- Using the day to choose, filter or rank cards (plan-setup R9 stays true).
- Group step / saved group profiles (build order 8).
- Plans for sessions created before plan-setup (A1).

**Later**
- Account My interests as a planner input, if a spec justifies linking an account to a session.
- Group profiles feeding the planner (build order 8).
- Block lengths and roles per occasion (e.g. Family time without drinks).
- Showing a place's hours or an "open until" line on its row.
- "pick one for us". (Swapping a block's match is the plan-swap spec.)
- Sharing the plan; saved plans (My Plans).

## User stories
- As a creator who set "Night out, 7 PM – 1 AM", I want our matches laid out as dinner, then something fun, then drinks, so that we have an evening, not a list.
- As a group, I don't want the plan to send us to a bar at 10 PM that closes at 9.
- As a guest, I want the plan without anyone learning what I passed on.
- As a creator planning Saturday on a Wednesday, I want the hours checked for Saturday, not tonight.
- As a creator who knows the time but not the day, I want to say so instead of guessing a day.
- As a creator who chose "Not sure yet" on When, I still want a sensible order for our matches.
- As anyone, I want to still see every match, including those that didn't fit.

## Decisions (user, 2026-11-24)
- **D1 Placement:** on the results screen, built from the matches. No new step in the loop.
- **D2 Interests:** the session's matches only. My interests stays out of sessions; principle 1's accounts exception, accounts R3 and my-interests D1 are unchanged.
- **D3 Split:** one rule for every window: blocks of about 90 minutes, 1 to 4 of them, labels by clock time. With no time window ("Not sure yet" on When), an order without times, following an evening shape.
- **D4 Fill:** whatever the session has (built places pool or curated cards), matches only; the 70% match rule settles disagreements.
- **D5 Fewer matches than blocks:** keep the blocks and show empty ones as "Free time". The block count no longer depends on the number of matches.
- **D6 Late blocks:** check real opening hours for Google place matches; curated cards get no hours check.
- **D7 Design:** existing match rows with a time-and-label line above each; no new design-snapshot component.
- **D8 Hours day:** a "Which day?" setup question (today, tomorrow, or one of the next 5 days). Opening hours are checked for that day.
- **D9 Consistency:** differences between viewers' plans caused by their hours fetches are accepted.
- **D10 Unknown hours:** the place fits any block, and the app never claims it's open.
- **D11 Open duration:** a place must be open for the whole block, start to end.
- **D12 Not sure of the day (2026-11-24, Q1 option a):** the Which day? step gets a "Not sure yet" tile. Choosing it stores no day, hours aren't checked, and the timed plan shows the generic note. It reuses the path for timed sessions created before this ships (A4). Amends D8.

## Requirements

**When a plan shows**
- **R1** The results screen must show a "Your plan" section when all of these hold:
  - results are showing (everyone has finished, as today);
  - there is at least one match (solo: at least one like);
  - the session was created with setup answers (it has an occasion);
  - at least one block or step holds a match (R9, R13).
  It is a **timed plan** if the session has a time window (with or without a stored day) and an **untimed plan** if the creator chose "Not sure yet" on When. It sits above the remaining matches, under the existing results heading.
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
  - the session's stored day, if it has one (R14).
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

**Untimed plan ("Not sure yet" on When)**
- **R12** An untimed plan uses the same rules (R4 to R8) on a nominal evening of 7 PM – 1 AM (4 blocks), with every match treated as fitting: no hours check, and no hours fields requested (R15).
- **R13** It then drops the empty steps and shows the rest as a numbered order (1, 2, 3, 4) with labels and no times, and no Free time steps. It has 1 to 4 steps: at least 1 because there is at least one match and pass 4 accepts any role. Unplaced matches go to "Also a match" (R11). It carries its own note (*Proposed copy*).

**Opening hours (timed plans, place matches only, D6)**
- **R14** **Plan day (D8).** The plan day is the day stored with the session (R27 to R35). Each block is checked on that day; a block, or the part of one, after midnight is checked on the next day. The day the results are viewed doesn't matter, so a plan viewed after its day has passed is the same plan. A timed session with no stored day has no plan day: hours are unknown for every place (R17), none are requested (R15), and the plan shows the generic timed note (*Proposed copy*). That covers both a creator who chose "Not sure yet" on Which day? (D12) and a timed session created before this ships (A4); the two behave identically.
- **R15** **What's fetched.** In a session with a stored day that shows a timed plan, the results-screen details fetch for each place match also requests the place's current and regular opening hours. It is the same single request per match row per results load (real-places R40, R45), with two more fields (V1). Nothing else changes:
  - the swipe screen, the card route, Try again and near-miss rows keep today's field mask;
  - curated sessions, untimed plans, timed sessions with no stored day ("Not sure yet" on Which day?, or created before this ships) and results with no match request no hours.
  The request carries no day, time or session data; the check is done on our server.
- **R16** **Open for a block (D11).** A place is open for a block when one opening period covers the whole block, from its start to its end, on the plan day:
  - the current hours are used when they cover every date the block touches; otherwise the regular weekly hours for those weekdays; otherwise the hours are unknown (R17);
  - closing exactly at the block's end counts as open;
  - opening exactly at its start counts as open;
  - a period that crosses midnight is followed into the next day;
  - a place shown as open 24 hours is open for every block.
  A place that is closed for any part of a block doesn't fit that block, but may fit another one.
- **R17** **Unknown hours (D10).** A place's hours count as unknown, and it fits every block (R8), when any of these holds:
  - its details fetch failed (and it shows today's couldn't-load row, real-places R46);
  - Google returned neither current nor regular hours covering the plan day;
  - the hours can't be read;
  - the session has no stored day (R14), in which case no hours were requested at all (R15).
  Unknown hours are never treated as closed and are never shown as "open".
- **R18** The hours are used only to place blocks in that response. They are never stored, cached, logged, sent to the browser, put in page HTML or a client payload, or shown. The browser sees only the resulting placement and the note (naming the plan day when one was checked) (principle 5, real-places R29, R45). Amended by plan-swap R15: the browser also receives each block's list of fitting match ids and each match's role; the hours themselves still never leave the server.
- **R19** Try again on a planned place row reloads that row as today (today's field mask, card route). It doesn't recompute or change the plan; the plan changes only on a new results load.

**Consistency, privacy, data**
- **R20** **Consistency (D9).** Within one view the plan is deterministic (R6). Different participants, or the same participant on reload, see the same plan unless a place's hours result differs between their views (a failed fetch, or Google's hours changing). That difference is accepted. Differences never come from, and never reveal, anything about swipes.
- **R21** The plan section never shows a count of people, a like count, "everyone", a mark for unanimous matches, or anything about individual swipes. Group results headings stay as today (plan-setup R20).
- **R22** The plan, its blocks, its times and any hours are never stored, logged, put in a URL, page title, metadata, link-preview tag, share or nudge message, or sent to analytics. No new `logEvent` names are added. A failed details fetch is logged as today (`places_details_failed`) and nothing more.
- **R23** The plan makes no OpenAI request and no Google request beyond today's results-row details fetches (R15). Photos are requested only for match rows, as today.

**Compatibility and accessibility**
- **R24** Pairs keep live match unchanged; groups and solo sessions are unchanged apart from the plan section. Swipe again, the nudge, near-misses and the zero-match flows behave exactly as today.
- **R25** In a curated session whose matches come from round 2 (the async-swipe swap round), the plan uses the final matches shown in results.
- **R26** The plan section is an ordered list in time (or step) order. Each item's time or step number and its label are read before its row. It uses design-system tokens and existing components only (D7).

**Setup: "Which day?" (D8, D12; amends plan-setup)**
- **R27** **Step order.** The setup asks: What's the occasion? → Who's coming? → When? → **Which day?** → Where?. Which day? shows only when When is a predefined block or Pick my own. After "Not sure yet" on When it's skipped: When goes straight to Where, and Back from Where returns to When. When Which day? was shown, Back from Where returns to it. The step indicator counts 5 steps throughout, so after "Not sure yet" on When it goes from "3 of 5" to "5 of 5" (A6).
- **R28** **Options.** Exactly 8 tiles, one tap each, which selects and moves to Where: "Today", "Tomorrow", the next 5 days, each as a weekday and date, and last "Not sure yet" (*Proposed copy*, D12). The 7 date tiles are worked out from the creator's device date when the step shows. Back keeps the selection, "Not sure yet" included. Changing When between a predefined block and Pick my own keeps the Which day? answer. Changing When to "Not sure yet" drops the Which day? answer (a day or "Not sure yet").
- **R29** **Stored form.** A day is stored with the session as a calendar date (year, month, day), with no time and no time zone (A5). It's read as the date in the area's local time. A session may store a day only if it stores a time window. With a time window the day is optional: a date tile stores that date, and "Not sure yet" stores no day and nothing else in its place (D12).
- **R30** **Validation.** When the session is created, the server checks the Which day? answer together with When:
  - with a time window, an answer is required: either "Not sure yet" or a real calendar date (`YYYY-MM-DD`) between the server's UTC date minus 1 and plus 7, inclusive. That range holds "today" to "today + 6" for any device time zone from UTC−12 to UTC+14;
  - with "Not sure yet" on When, any Which day? answer (a date or "Not sure yet") is refused.
  A failed check follows plan-setup R6: no session is created, no Google or OpenAI call is made, nothing about the answer is logged, and the generic create error shows with the answers kept.
- **R31** **Immutable.** The day, or its absence, can't change after create, like the other setup answers (the database trigger that guards them covers it). A session created with "Not sure yet" on Which day? can't gain a day later.
- **R32** **Where it shows.** A stored day appears in the summary line, between the group size and the time (*Proposed copy*), on every screen that shows it (plan-setup R8), and in the timed plan's note when hours were checked (*Proposed copy*). It's shown exactly as stored, with no time-zone conversion. With no stored day, the summary line is plan-setup's, with no day part, and the timed plan shows the generic note; "Not sure yet" itself is never shown after setup. It never appears on the join, full, expired or not-found screens (the join screen still shows only the occasion, plan-setup R12). It never appears in a URL, page title, metadata, link-preview tag, share or nudge message, or analytics. Setup answers, the day included, stay in React state only (CLAUDE.md, *Setup answers never go in a URL*).
- **R33** **Swipe again.** The pre-filled setup (plan-setup R37) pre-fills Which day? as follows, for a session with a time window:
  - a stored day that is today or later on the creator's device date: that date's tile is pre-selected;
  - a stored day that has passed: nothing is pre-selected, and the creator must tap a tile (a date or "Not sure yet") to go on;
  - no stored day ("Not sure yet" on Which day?, or a timed session created before this ships): "Not sure yet" is pre-selected.
  A session with "Not sure yet" on When pre-fills no Which day? answer; if the creator changes When to a time, Which day? shows with nothing selected. The pre-fill is rendered for that participant only, as today.
- **R34** **Not sent anywhere.** The day is never sent to OpenAI, Google or any other third party, and doesn't change which cards anyone gets, the pool, the searches or the ranking (plan-setup R9). It's used only for the summary line, the hours check (R14) and the plan note.
- **R35** **Retention.** A stored day is deleted with the session (7-day expiry plus the daily cleanup, plan-setup R42); "Not sure yet" stores nothing to delete. A stored day is at most 6 days after the creator's date at create, so it always falls inside the session's 7-day life. A window crossing midnight on the last day can end a few hours after expiry; once the session expires, results and the plan are gone like everything else.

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
- Not sure yet on When, bar, bowling, cafe: on the nominal 7 PM – 1 AM evening, pass 1 puts the bar at 10:00, pass 2 puts the bowling at 7:00 and pass 4 puts the cafe at 8:30. Shown untimed, in that order: 1 Something fun (bowling), 2 Coffee & sweets (cafe), 3 Drinks (bar).

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Time window (existing) | creator, setup | participants (summary line; now also block times) | deleted with the session (plan-setup R42) |
| Matches (existing) | derived from everyone's swipes | participants, on results | deleted with the session |
| Plan day (calendar date, no time zone; optional, none stored for "Not sure yet") | creator, "Which day?" setup step | participants (summary line, plan note); never visitors | deleted with the session (R35) |
| Opening hours (current and regular) of place matches | Google Place Details, fetched on each results view | server memory for that response only; nobody sees them | never stored or cached (R18) |
| The plan (blocks, times, labels) | computed on each results view | participants, on results | never stored (R22) |
| Place details in rows (existing) | Google, fetched on view | participants | never stored (real-places R29, R45) |

Not collected or used: account data, My interests, picks, free text, queries, like counts, location beyond the typed area, a time zone, a year shown to anyone.

## Privacy & safety review
1. **No personal data:** complies. The one new stored item is the plan day: a date picked from 7 fixed tiles, never typed, with no name attached, kept like the existing time window. It's optional: "Not sure yet" stores nothing (D12, R29). Opening hours are business data, not personal data. My interests and accounts are not read (D2, R6), so principle 1's accounts exception stays as is.
2. **Nobody sees anyone else's individual swipes:** complies.
   - The plan uses only matches, fixed roles, the stored day and place hours, never counts or who liked (R6, R21).
   - A match placed first, or left in "Also a match", reveals nothing about how many liked it.
   - Plans may differ between viewers only because of hours fetch results (R20, D9), never because of swipes.
   - In groups of 4 to 6 a planned block can include someone's pass, as any match can, and nobody learns who.
3. **Results only after everyone finishes:** complies. The plan shows only on results (R1, R3). The live match, round 2 and group counts exceptions are unchanged (R24).
4. **Unguessable links, fixed session size:** complies; nothing changes for joining. Visitors see no plan (R3).
5. **Short retention:** complies. A plan day, when chosen, is stored with the session and deleted with it (R35); the plan itself is never stored (R22). The hours follow principle 5's Google rule: Place Details are "fetched fresh on every view" and Google place content is never stored. Hours are used for one response and discarded (R18). Google's own retention of request data (the known §4.4(a) exception) is unchanged, since the requests are the same ones made today. That the fields are allowed for this use, and not cached, is item V3 to verify.
6. **Server-only data access:** complies. The hours come from the server's existing results fetch. The browser receives no hours and makes no Google request (R18, R23).
7. **Cookieless, URL-masked analytics:** complies; no events, props or URLs are added (R22).

Abuse scenarios considered:
- **Stalking or locating someone:** the stored day turns "an evening, roughly here" into "Sat 28 Nov, 10 PM, bar X". With the area, the time window and place names, a participant now knows the date, time and venue. This is the largest privacy change in this spec.
  - The day is optional: a creator who doesn't want to commit to one taps "Not sure yet", and the session then carries no more than plan-setup's (area, time window, no date) (D12).
  - The day is shown only to participants, never to visitors on the join screen, and never in URLs, previews, share text or analytics (R32). It isn't sent to any third party (R34) and is deleted with the session (R35).
  - The plan can't be shared from the app and isn't stored (R3, R22).
  - Someone who joined through a forwarded link (a risk plan-setup accepted) sees it too, and screenshots can't be prevented.
  - Flagged as a conflict below; no principle is weakened.
- **Inferring individual swipes:** prevented by R6. Identical matches and hours give identical plans whatever the swipes. Ordering by like count would break principle 2, and AT13 tests for it.
- **Pressure or retaliation:** nobody is singled out, and a "no" stays as private as today. The notes (R13, *Proposed copy*) present the plan as a suggestion.
- **Catfishing and fake profiles:** don't apply; there are no profiles.
- **Sharing someone's data without consent:** no personal data is involved, and account interests are not used.
- **Unsafe or useless suggestions:** places that are closed are not placed (R16). Curated cards, places with unknown hours and sessions with no stored day aren't checked (R14, R17). The notes say hours can change or must be checked before going.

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
- **AT17** (R14, R16) Given a "Night out" session (7 PM – 1 AM) with stored day Fri 27 Nov:
  - a bar whose Friday period runs 5 PM – 2 AM fits the 11:30 PM – 1 AM block;
  - a bar whose Friday period ends at 12 AM doesn't fit it, but fits 10 PM – 11:30 PM;
  - viewing results on Fri 27 Nov and again on Mon 30 Nov, with the same hours fixtures, gives the same plan;
  - the note reads "Opening hours checked for Fri 27 Nov."
- **AT18** (R14, R16) Given a place closed on Mondays, When the stored day is a Monday, Then it fits no block; When it's a Tuesday, Then it fits. Given current hours that don't cover the stored day (fixture) and regular hours that do, Then the regular hours decide; given neither, Then the hours are unknown (R17).
- **AT19** (R17) Each of these counts as unknown hours, so the place fits every block:
  - a details fetch that fails (the row shows today's couldn't-load state and keeps its block and label);
  - a response with neither current nor regular hours covering the stored day;
  - unreadable hours.
- **AT20** (R14, R15, R17) Given a timed places session created before this ships (time window, no stored day), Then no hours fields are requested, every place fits as unknown, the plan is built, the generic note shows, and the summary line is today's (no day).
- **AT20a** (R14, R15, R17, R32, D12) Given a places session "Night out" (7 PM – 1 AM) created with "Not sure yet" on Which day?, matches restaurant, museum (a fixture closing at 6 PM every day), bar, When results show, Then:
  - the results-row details requests carry today's field mask with no hours fields;
  - every place fits as unknown, so the plan is 7:00 Dinner (restaurant), 8:30 Something fun (museum), 10:00 Drinks (bar), 11:30 Free time;
  - the note reads "Just a suggestion. Check opening times before you go." and names no day;
  - the plan equals the one AT20's older session gets for the same matches.
- **AT21** (R15, R23) Request checks:
  - A timed places session with 3 matches, one results load: exactly 3 Place Details requests, each with today's fields plus current and regular opening hours, and no day or session data in the request; photos only for those match rows; no OpenAI request.
  - A swipe-screen load, a card-route fetch and a Try again: today's field mask, no hours.
  - An untimed places session, a timed places session with "Not sure yet" on Which day?, a curated session, and a places session with only near-misses: no hours fields requested.
- **AT22** (R18) Given a timed plan built with hours, When the HTML, the RSC/client payload, server logs, the database and analytics are inspected, Then no opening hours or periods appear anywhere; only the placement and the note naming the stored day are visible.
- **AT23** (R19) Given a planned place row in the couldn't-load state, When Try again succeeds, Then the row shows the place, the plan's blocks are unchanged, and the card route's request has no hours fields.
- **AT24** (R20) Given two participants of one session viewing results with identical hours fixtures, Then the plans are identical, whenever each views them. Given one participant's fetch for the bar fails (unknown hours) while the other's says it's closed at 10 PM, Then their plans may differ only in that bar's placement; a source test confirms the plan function takes no swipe, count or participant input.

**Untimed plan**
- **AT25** (R12, R13) Given "Not sure yet" on When with matches bar, bowling, cafe, Then the plan is a numbered order: 1 Something fun (bowling), 2 Coffee & sweets (cafe), 3 Drinks (bar), with no times, no Free time and the untimed note; no hours are requested.
- **AT26** (R13) Given "Not sure yet" on When with 6 matches including 2 restaurants, Then the order has exactly 4 steps with at most one meal, and the remaining 2 matches are under "Also a match". Given a single match, Then the order has 1 step.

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
- **AT32** (R22) Given a session with a plan, When the database, server logs, analytics payloads, page title and metadata, share and nudge texts and every URL are inspected, Then none contains the plan, a block label or a block time, the day appears in the database only as the session's stored day and on screen only in the summary line and plan note, and no new `logEvent` name exists.
- **AT33** (R24) Given a pair session, When the second person likes a card the first already liked, Then live match pops up exactly as today. Swipe again from results with a plan opens the pre-filled setup as today.
- **AT34** (R26) Given a timed and an untimed plan, When read with a screen reader, Then each is an ordered list and each item reads time (or step number) and label before its row; the design-system scan and client-handlers tests pass.

**Setup: Which day?**
- **AT35** (R27) Given setup, When the creator taps an occasion, a group size and "Dinner and a bit", Then "Which day?" shows as "4 of 5", followed by Where ("5 of 5"), and Back from Where returns to Which day?. When they instead tap "Not sure yet" on When, Then Where shows next as "5 of 5", and Back from Where returns to When.
- **AT36** (R28) Given a device date of Fri 27 Nov 2026 at 11:50 PM, When Which day? shows, Then there are exactly 8 tiles: Today, Tomorrow, Sun 29 Nov, Mon 30 Nov, Tue 1 Dec, Wed 2 Dec, Thu 3 Dec and Not sure yet, in that order. One tap on any tile, "Not sure yet" included, moves to Where. Back keeps the selection, "Not sure yet" included. Switching When from "Dinner and a bit" to Pick my own keeps the Which day? answer; switching When to "Not sure yet" drops it, whether it was a date or "Not sure yet".
- **AT37** (R29, R32) Given a created session with "Date", 2 people, Sat 28 Nov and 7 PM – 10 PM, Then the database holds the date 2026-11-28 with no time or zone. The summary line on the start, picks, waiting, places waiting, done and results screens reads "💘 Date · 2 people · Sat 28 Nov · 7 PM – 10 PM". Given the same answers with "Not sure yet" on Which day?, Then the session stores the time window and no day, and the summary line reads "💘 Date · 2 people · 7 PM – 10 PM" on those screens, with no "Not sure yet" text. A session with "Not sure yet" on When stores no day and its summary line has neither day nor time.
- **AT38** (R30) Given a server UTC date of 2026-11-27, When `createSession` is posted with each of these, Then no session is created, no Google or OpenAI request is made, nothing about the answer is logged, and the generic error shows:
  - a time window and no Which day? answer at all;
  - "Not sure yet" on When and a day;
  - "Not sure yet" on When and "Not sure yet" on Which day?;
  - `2026-02-30`, `28/11/2026` or `2026-11-28T10:00`;
  - `2026-11-25` (minus 2) or `2026-12-05` (plus 8).
  `2026-11-26` (minus 1), `2026-12-04` (plus 7), and a time window with "Not sure yet" on Which day? are accepted.
- **AT39** (R31) Given a session with a stored day, When an update changes the day directly in the database, Then the trigger rejects it. Given a timed session with no stored day, When an update sets a day, Then the trigger rejects it (pgTAP).
- **AT40** (R32) Given a session with a stored day, Then the day appears nowhere on the join, full, expired or not-found screens, nor in any URL, page title, metadata, link-preview tag, share or nudge text, or analytics payload, at any step of setup or after.
- **AT41** (R33) Given results whose session day is Sat 28 Nov, When the creator taps Swipe again on Fri 27 Nov (device date), Then Which day? pre-selects Sat 28 Nov. When they tap it on Sun 29 Nov, Then nothing is pre-selected and Where can't be reached until they tap a date or "Not sure yet". Given results of a timed session with no stored day (created with "Not sure yet" on Which day?, or before this ships), When Swipe again is tapped, Then "Not sure yet" is pre-selected on Which day?. Given results of a session with "Not sure yet" on When, When the creator changes When to "Night out" in the pre-filled setup, Then Which day? shows with nothing selected. No case puts the day in a URL.
- **AT42** (R34) Given two places sessions identical except for the stored day, When picks are submitted and pools built, Then every OpenAI and Google request is byte-identical. Given a curated session with a stored day, Then results show the day in the summary line and no hours are requested.
- **AT43** (R35) Given a session expired for over a day, When the daily cleanup runs, Then its stored day is deleted with it.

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
| R14 | AT17, AT18, AT20, AT20a |
| R15 | AT20, AT20a, AT21 |
| R16 | AT14, AT15, AT16, AT17, AT18 |
| R17 | AT19, AT20, AT20a |
| R18 | AT22 |
| R19 | AT23 |
| R20 | AT24 |
| R21 | AT13 |
| R22 | AT32 |
| R23 | AT21 |
| R24 | AT33 |
| R25 | AT5 |
| R26 | AT34 |
| R27 | AT35 |
| R28 | AT36 |
| R29 | AT37 |
| R30 | AT38 |
| R31 | AT39 |
| R32 | AT20a, AT37, AT40 |
| R33 | AT41 |
| R34 | AT42 |
| R35 | AT43 |

## Verify before building (first plan task; any conflict sends the spec back)
- **V1 Field names and price tier.** Today's mask (`DETAILS_FIELD_MASK` in `src/lib/places/details.ts`) is `id,displayName,addressComponents,rating,userRatingCount,priceLevel,priceRange,photos`. Real-places T01b recorded that it bills as **Place Details Enterprise** ($20.00 per 1,000 global, 1,000 free a month, checked 2026-11-16), because rating and price are Enterprise fields. Proposed addition: `currentOpeningHours` and `regularOpeningHours`. No `utcOffsetMinutes` is needed now that the day is stored (R14).
  - Not verified here: no network access. The expectation is that opening hours are also Enterprise fields, so a request already billed at Enterprise stays at Enterprise and the price per request is unchanged. The first task must confirm this against Google's Places API (New) pricing and field-to-SKU docs and record sources and dates.
  - If either field bills at a higher tier (for example Enterprise + Atmosphere), stop and bring the price to the user.
  - The number of requests is unchanged (R15). The `GetPlace` quota is unaffected.
- **V2 Representation.** How `currentOpeningHours` expresses:
  - periods crossing midnight;
  - open 24 hours;
  - special days and holidays;
  - its date range (does it cover today + 6 and the morning of today + 7?);
  - places with no hours.
  Also how `regularOpeningHours` expresses the same cases, so the fallback in R16 is sound.
- **V3 Terms.** Whether using opening hours to arrange or omit places in our UI, without displaying them, is fine under the Google Maps Platform terms and the Places policies (attribution for content used but not shown; ToS 3.2.3). Confirm that using them for one response with no storage meets the no-caching rule. Record it with the other accepted terms items if it's a risk.

## Proposed copy
- Section heading: "Your plan".
- Timed block line: "<start> – <end> · <label>", e.g. "7 PM – 8:30 PM · Dinner".
- Labels: "Brunch", "Lunch", "Dinner", "Late-night bite", "Drinks", "Late-night drinks", "Coffee & sweets", "Something fun", "Free time".
- Free time sub-line: "Nothing you matched fits here. Wander, rest or improvise."
- Which day? step title: "Which day?". Tiles: "Today", "Tomorrow", then "<Wkd> <d> <Mon>", e.g. "Sun 29 Nov", then 🤷 "Not sure yet" (the same label and emoji as When's tile).
- Summary line with a day: "<emoji> <occasion> · <size> · <Wkd> <d> <Mon> · <start> – <end>", e.g. "💘 Date · 2 people · Sat 28 Nov · 7 PM – 10 PM".
- Summary line with a time window and no day: plan-setup's, e.g. "💘 Date · 2 people · 7 PM – 10 PM".
- Timed note, when the session has a stored day and at least one place's hours were checked: "Opening hours checked for <Wkd> <d> <Mon>. They can change, so check before you go."
- Timed note otherwise (no stored day, a curated session, or every place's hours unknown): "Just a suggestion. Check opening times before you go."
- Untimed step line: "<n> · <label>", e.g. "1 · Dinner".
- Untimed note: "No time set, so here's an order to try. Check opening times before you go."
- Remaining matches heading: "Also a match".

## Changes to earlier specs (history lines in the build PR, after approval)
- **real-places R30** ("matches listed in pool order"): in sessions with a plan, planned matches appear in plan order and the rest in pool order (R11).
- **real-places R45** (details fields): for results-screen match rows in sessions with a timed plan, the fetch also requests current and regular opening hours (R15). R40's request counts are unchanged.
- **real-places D6** and its out-of-scope "opening hours": still true for the pool, which isn't filtered by hours. Opening hours are now used for plan placement only (D6 here).
- **plan-setup R9** stays true: the time window still doesn't change any cards. Its out-of-scope line "splitting the time into blocks" is now this spec.
- **plan-setup D14** ("no date"), **R5** (When), **R6** (validation), **R8** (summary line), **R37** (Swipe again pre-fill) and *Fixed lists*: amended by the Which day? step (R27 to R35): an optional date ("Not sure yet" stores none, D12). Setup gets a fifth step (`SETUP_STEPS`), `parseSetup` gets a day answer (a date or "Not sure yet", required with a time window, refused without one), `summaryLine` includes a stored day, `prefillFrom` pre-fills the day or "Not sure yet" (R33), the `sessions_setup_immutable` trigger covers the new column, and `db:types` is regenerated. The join screen (R12) and expiry (R42) are unchanged, except that R42 now also deletes the day.
- **CLAUDE.md:**
  - a *Current status* line for the planner;
  - the `src/lib/core/` list gains the planner rules;
  - the Google Places section notes the results-row field mask and the hours rule ("used for one response, never stored or sent to the browser");
  - the *Schema* line gains the session's stored day, and the setup notes gain the fifth step.
  No principle changes.

## Assumptions
- **A1:** Sessions created before plan-setup (no occasion) get no plan, not the untimed order. Plan-setup R35 keeps them as they were. They expire within 7 days of plan-setup's deploy (2026-11-21), so few, if any, will still be alive when this ships.
- **A2:** Untimed plans use the nominal 7 PM – 1 AM evening for roles and labels, and drop empty steps, so labels like "Dinner" and "Late-night drinks" can appear without times.
- **A3:** A place closed for a block isn't marked in "Also a match"; the plan simply doesn't place it. Hours are never shown.
- **A4:** Timed sessions created before this ships (a time window but no stored day) get a timed plan with no hours check. They expire within 7 days. Since D12 the same path also serves "Not sure yet" on Which day?; the two can't be told apart and behave identically, including Swipe again pre-selecting "Not sure yet" (R33).
- **A5:** The day is stored as a calendar date picked on the creator's device, not as an offset from create time. The server can't know the creator's local date: curated sessions have no area, and places sessions don't store a time zone. An offset would need that date to mean anything, while a plain date means the same to everyone and to the hours check (which reads place hours in the place's own local time). The date is assumed to be the area's date. A creator planning a trip in another time zone near midnight could get "Today" off by one; that's accepted.
- **A6:** The setup step indicator counts 5 steps throughout, and skips "4 of 5" after "Not sure yet" on When, so the total never changes mid-flow. "Not sure yet" on Which day? doesn't skip anything: Where is "5 of 5" as after any day.

## Open questions
None. All earlier questions are answered (D1 to D12).

## History
- 2026-11-24 draft written (issue #15): plan on the results screen from matches only, 1 to 4 blocks capped by matches, fixed roles and labels, nothing stored, no account data; open questions 1–7.
- 2026-11-24 revised with the user's answers (D1–D7):
  - placement on results; matches only; one 90-minute rule; an untimed evening order for "Not sure yet" (A1: pre-plan-setup sessions get none); whatever the session has, with the 70% rule; Free time blocks (block count no longer capped by matches; filled in passes by preference rank; all-Free shows no plan); opening-hours check for place matches from the existing results fetch (plan day, open-for-block rule, unknown hours, never stored; V1–V3 to verify); existing rows with a time line.
  - New open questions 1–4 (plan day, plans differing between viewers, unknown hours, open-for-block).
- 2026-11-24 revised with the user's answers to the follow-ups (D8–D11):
  - D8: a "Which day?" setup step after When, skipped for "Not sure yet" (R27 to R35). It stores a calendar date (A5), validated against UTC −1 to +7, and immutable. It shows in the summary line and plan note, never on the join screen or in URLs. Swipe again pre-fills it only if it hasn't passed. It isn't sent to third parties and is deleted with the session.
  - The plan day is now the stored day (R14), with current hours and a fallback to regular hours (R15, R16); `utcOffsetMinutes` is dropped. Older timed sessions with no day get no hours check (A4).
  - D9 to D11: differences between viewers are accepted (R20); unknown hours fit any block (R17); a place must be open for the whole block (R16).
  - Privacy review updated for the stored date (stalking risk). New ATs: AT35 to AT43; AT17, AT18, AT20 to AT24 and AT32 revised. New open question 1 ("Not sure yet" on the day step).
- 2026-11-24 revised with the user's answer to question 1 (D12, option a):
  - Which day? has 8 tiles, the last "Not sure yet" (R28). The day is optional with a time window and refused without one; the server requires an explicit Which day? answer with a time window (R29, R30). "Not sure yet" stores no day, requests no hours and shows the generic note, the same path as older timed sessions (R14, R15, R17, A4). The summary line has no day part then (R32). Swipe again pre-selects "Not sure yet" for a timed session with no day, and nothing for a passed day (R33). The trigger also stops a day being added later (R31).
  - "Not sure yet" on When and on Which day? are now named apart throughout. New AT20a; AT21, AT25, AT26, AT35 to AT39 and AT41 revised; privacy review notes the day is optional. No open questions.
- 2026-11-24 built (plan.md T01–T10); V1–V3 recorded in plan.md *Step 0*. The user accepted the V3 terms item (§3.2.3(c)) as a risk.
- 2026-11-24 wording clarifications from the build (requirements unchanged):
  - R16: "one opening period covers" is read as "one merged span covers": abutting periods merge (plan D-P6), so AT15's 6 PM–12 AM plus 12 AM–2 AM fits.
  - R17: an empty `periods` list is a place that is never open, so it counts as closed, not unknown (plan D-P4).
  - R19/AT23: results rows have no Try again (the card route serves only the swipe view), so R19 holds trivially; AT23 is covered by source tests (no retry on results rows, card route mask unchanged).
- 2026-11-25 amended by plan-swap (GitHub #16): swapping a block's match is now that spec (out of scope and *Later* updated); R18 amended (per-block fit lists of match ids reach the browser, never hours); R11 still holds after every swap.
