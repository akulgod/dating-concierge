# Plan setup: occasion, group size, time window (and sessions for 1 to 6 people)

Status: shipped <!-- draft → approved (user only) → building → shipped -->
Slug: plan-setup
Build order: 1 of 10 (GitHub issue #13; feeds #3 planner and #8 group step)
Depends on: core-loop, preferences, live-match, async-swipe, design-system (shipped); real-places and llm-call-log (built). Touches the same landing screen as area-autocomplete (PR #12, branch `claude/serene-brahmagupta-s4w231`). PR #12 merges first, and plan-setup rebases onto it (D27).

## Summary
Before a session exists, the creator taps through three playful question screens, one tap each: **What's the occasion?**, **Who's coming?** and **When?** (a predefined block such as "What's a curfew?, 9 PM to 3 AM", their own start and end, or "Not sure yet"), then the existing **Where?** screen. The answers are stored with the session and shown to its participants as one summary line. Visitors see the occasion on the join screen. In this slice the answers don't change the cards. The group-size answer is real (D1, D2): a session holds exactly the chosen number of people, **1 to 6**.

In a group, a card is a **match when at least 70% of the group liked it**, rounded up: 2 of 2, 3 of 3, 3 of 4, 4 of 5, 5 of 6 (D3). Groups of 3 or more have no live match (D6). On their done screen they see how many people have joined and finished (D7). This is built as **two PRs from this one spec** (D16). PR 1 ships the setup questions, with every session still a pair. PR 2 ships sessions of 1 to 6.

**This changes CLAUDE.md principles 2, 3 and 4** and the *Roles* section (wording in *Proposed copy*). It also supersedes parts of core-loop, async-swipe, live-match and real-places for sessions with 1 or 3+ people (*Changes to earlier specs*). Pairs, old and new, behave as today, except for the summary line, the occasion on the join screen and the pre-filled Swipe again flow (R35 to R37).

## Problem & users
- **Creator:** wants to plan something specific, such as a birthday night out with 4 friends, a date or a solo afternoon. Today every session is "two people, any time". A group of 4 can't use the app at all, and someone alone has to fake a second person.
- **Guest:** one of up to 5 people who join through the link, with no account. Each wants the same as today: to say no without being singled out, and to see only what the group agrees on.
- **Visitor:** anyone else with the link. Before joining, they see the join screen with the occasion (D12). Otherwise they see only full, expired or not-found, and learn nothing about the time, area or group.

What goes wrong today: a plan starts with a single "Where?" field and a fixed pair. The app doesn't know what the plan is for or when it happens, which the planner (#3) and group step (#8) need, and groups other than pairs are impossible.

## Scope
**In scope**
- Three question screens before the existing Where screen, with the v1 lists in *Fixed lists* (D15).
- Storing occasion, group size and time window with the session. Showing a summary line to participants, and the occasion on the join screen.
- Sessions of 1 to 6 people. This covers joining, full, waiting, joined and finished counts, the 70% match rule, near-misses, the curated swap round and the places pool, all generalised to N people. There is no live match in groups.
- Solo sessions (N = 1): no link sharing; results are the person's own likes.
- "Swipe again" opening the setup pre-filled with the previous answers.
- CLAUDE.md principle, role and architecture updates, and history lines in earlier specs.
- Two build slices (D16, R44).

**Out of scope** (this feature)
- Using occasion or time to choose, filter or rank cards (the planner, #3), opening hours, splitting the time into blocks.
- A calendar date or day of the week; time zones.
- Inviting by anything other than the link; saved friend or group profiles (#8); accounts (#7).
- Changing the group size, leaving, or removing someone after create.
- Showing results before everyone has finished, or closing the group early (D4).
- Showing like counts, vote tallies, or which matches were unanimous.
- Groups above 6 (D2).
- Sending occasion, group size or time window to OpenAI, Google or analytics.
- Live match in groups of 3 or more (D6).

**Later**
- Planner (#3) reads occasion and time window.
- "Go with who's here": the creator closes the group early.
- Pre-selecting the group size from the occasion (e.g. Date → 2).
- Creator can remove a person or reset a spot (needs some identity, #7).
- Retiring 2-person-only code paths once no pre-deploy session is alive (7 days after deploy).

## User stories
- As a creator, I want to tap "Birthday", "A group of 5" and "Night out" in three taps, so that the plan feels like a game, not a form.
- As a creator planning alone, I want to swipe on my own without sharing a link, and see what I liked.
- As a creator of a double date, I want exactly 4 people to be able to join, and nobody else.
- As a guest in a group, I want to say no to an idea without anyone learning it was me.
- As anyone in a group, I want to see the ideas most of us liked, without one "no" blocking everything.
- As someone who got the link, I want to see what the occasion is before I join.

## Decisions
- **D1 (user, 2026-11-21):** the group-size answer is real. Lift the 2-person limit now: a session allows the chosen number of people, including solo = 1. Legacy 2-person sessions must keep working. Principles 2 to 4 must be amended explicitly.

Answers to the first draft's open questions (user, 2026-11-21):
- **D2 (Q1) Upper bound:** 6 people.
- **D3 (Q2) Match rule:** not unanimous. A card is a match when at least 70% of the group liked it. The share is one configurable constant in `src/lib/core` (no env var). Rounded up, this gives: pair 2 of 2, 3 people 3 of 3, 4 people 3 of 4, 5 people 4 of 5, 6 people 5 of 6. Privacy impact: in groups of 4 to 6, a match can include a pass, so a match no longer means everyone said yes; nobody learns who passed (*Privacy & safety review*, principle 2).
- **D4 (Q3) No-shows:** results wait for all N to join and finish.
- **D5 (Q4) Near-misses:** the top-liked cards below the match threshold, with no counts.
- **D6 (Q5) Live match:** none in groups of 3 or more. Pairs keep today's live match unchanged.
- **D7 (Q6) Join status:** participants see the joined count and "x of N finished". This has a privacy and pressure impact (principle 3).
- **D8 (Q7) Places search:** at most 3 searches; each person is served by at least min(3, ⌊8 / N⌋) cards.
- **D9 (Q8) Curated fallback:** a swap round of the unseen cards from everyone else's decks.
- **D10 (Q9) Solo results:** the cards you liked, in deck order.
- **D11 (Q10) Occasion and time:** stored, and shown in the summary line.
- **D12 (Q11) Join screen:** shows the occasion only, to visitors before joining. Anyone the link is forwarded to sees it.
- **D13 (Q12) Swipe again:** the full setup again, pre-filled with the previous answers.
- **D14 (Q13) Time rules:** 30-minute steps, 1 to 12 hours, crossing midnight allowed, no date; setup answers are lost on reload.
- **D15 (Q14) v1 lists:** as proposed in *Fixed lists*.
- **D16 (Q15) Shipping:** one spec, two PRs. PR 1 = setup questions, sessions stay pairs. PR 2 = groups of 1 to 6.

Answers to the second draft's open questions (user, 2026-11-21):
- **D17 (Q1) PR 1:** "Who's coming" is hidden until PR 2. PR 1 asks occasion and time only, and every PR 1 session is a pair.
- **D18 (Q2) Finished count:** "y of N finished" counts the current round and restarts at 0 when round 2 starts.
- **D19 (Q3) Where counts show:** "x of N here" and "y of N finished" show on the done screen **and on the swipe screen**, so there's live progress while swiping. This applies to groups (3 or more) only; pairs keep today's screens and copy (main session's reading of the answer). The extra pressure is recorded under principle 3.
- **D20 (Q4) Match constant:** must be greater than 0.5 and at most 1, enforced by a test.
- **D21 (Q5) Results heading:** one neutral heading, "Your group said yes to:", with no unanimity marker.
- **D22 (Q6) Places waiting:** in groups, the places waiting screen shows "x of N picked". The privacy impact is recorded under principle 3.
- **D23 (Q7) Swipe again Where:** the stored area text is pre-filled. If it's unchanged, the stored area is reused, so there's no extra lookup while the bounds are fresh.
- **D24 (A24, user 2026-11-21) Swipe-screen count freshness:** the counts on the swipe screen refresh on page load and with each swipe reply. There's no polling on the swipe screen, and live-match R16 is unchanged.

Answers to gaps found in planning (user, 2026-11-21):
- **D25 Swipe again after a fallback:** if a places session fell back to curated, Swipe again still pre-fills the stored area text. The participants already saw it on the picks screen, and only the participant who tapped gets the pre-fill.
- **D26 Time tiles:** each preset time block shows as one label per tile, for example "Brunch o'clock · 11 AM – 2 PM". It uses today's `PickTile` (emoji plus one label), so the design system doesn't change.
- **D27 Order with area-autocomplete:** PR #12 merges first, and plan-setup rebases onto it.
- **D28 PR 2 copy:** the missing PR 2 strings are added to *Proposed copy*. They're the senior-developer's proposals, adopted as written. This is not real-places D28, the launch gate.

## Terms
- **N:** the session's group size, fixed at create. Pre-deploy sessions, and every session created by PR 1, have N = 2.
- **Solo** = N 1; **pair** = N 2; **group** = N 3 to 6.
- **Participant:** the creator or a guest of the session. **Everyone** = all N participants.
- **Group full:** N participants have joined.
- **T(N), the match threshold:** the smallest number of likes that is at least the match share × N, that is, ⌈share × N⌉, with share = 0.7 (D3). T(1) = 1, T(2) = 2, T(3) = 3, T(4) = 3, T(5) = 4, T(6) = 5.
- **Like count of a card:** how many participants liked it.

## Requirements

### A. Setup questions
- **R1** Tapping Start on the landing page opens the setup: Occasion, Who's coming, When, then Where, in that fixed order (**Assumption A1**). Where is today's area screen with today's rules (real-places R1 to R4). The session is created only when Where is confirmed; nothing is sent to the server before then.
- **R2** Each question screen shows one question, a step indicator ("1 of 4" to "4 of 4"; "1 of 3" to "3 of 3" in PR 1, R44), and large tappable tiles with an emoji and a short label (*Fixed lists*, *Proposed copy*). Tapping a tile moves to the next screen at once, with no Next button, except where R4 and R5 need a confirm. A Back control on every screen after the first returns to the previous screen, with the earlier answer shown as selected. Tiles work by touch, mouse and keyboard, and screen readers announce the question and each tile's label.
- **R3** **Occasion:** exactly one of the v1 occasions (*Fixed lists*). No free text.
- **R4** **Who's coming:** exactly one of these tiles: Just me (1), The two of us (2), Double date (4), or A group. A group shows a − / + control from 3 to 6 (starting at 3) and a confirm button. The group size is a whole number from 1 to 6 (D2). Any combination of occasion and group size is allowed (**Assumption A3**).
- **R5** **When** (D14): exactly one of the predefined blocks (*Fixed lists*), **Not sure yet** (no time window), or **Pick my own**. Pick my own shows a start and an end time in 30-minute steps and a confirm button:
  - an end earlier than the start means the next day ("9 PM to 2 AM" is 5 hours);
  - the window must be at least 1 hour and at most 12 hours. Equal start and end, or anything outside 1 to 12 hours, shows the inline error in *Proposed copy* and doesn't move on;
  - times are local wall-clock times with no date and no time zone, shown exactly as chosen.
- **R6** The server validates all answers when it creates the session, against the same fixed lists and rules. If any answer is missing or invalid, no session is created and no Google or OpenAI call is made. The creator sees today's generic create error (*Proposed copy*) on the Where screen, with their answers kept. Answers are kept while moving Back and forward within the setup, and are never kept across a page reload (D14; for Swipe again see R37).
- **R7** The answers must never appear in any URL (path, query or fragment), page title, metadata (including link-preview tags), share or nudge message, server log or analytics event. Moving between setup screens must not create separate analytics page views that reveal an answer.
- **R8** Occasion, group size and time window are stored with the session and can't be changed after create (D11). They're shown only to the session's participants, as one summary line on these screens (*Proposed copy*): the start screen, the picks screen, the "Getting your cards ready…" screen (`waiting_picks`), the places waiting screen (`waiting_pool`, real-places R13), the done screen and results. The only exception is the occasion on the join screen (R12). None of them appears on the full, expired or not-found screens.
- **R9** In this slice, occasion and time window don't change which cards anyone gets, the deck size, the pool, the searches or the ranking. They aren't sent to OpenAI, Google or any other third party. Group size changes only who can join and how waiting, matching and results work (sections B to F).

### B. Group size, joining and progress
- **R10** A session holds at most N participants: the creator plus up to N − 1 guests. While fewer than N have joined, a visitor opening the link sees the join screen. Once the group is full, a visitor sees the full screen: "This session is full." when N isn't 2, and today's "This session already has two people." for pairs (*Proposed copy*). A solo session is full from the moment it's created.
- **R11** Joining is first come, first served: the first N − 1 different browsers to tap Join become guests. Concurrent joins must never produce more than N participants, and a browser that loses the race sees the full screen. A browser that is already a participant and taps Join again (for example from an old tab) keeps its one spot and is taken to its current screen.
- **R12** **Join screen (D12):** for a session with an occasion, the join screen shows that occasion's emoji and label (*Proposed copy*) together with today's join content. Groups get the group wording of the join line (*Proposed copy*). It shows nothing about the time window, area, group size, how many have joined, or anyone in the session. Anyone who opens the link while the group isn't full sees the occasion, including people the link was forwarded to. The occasion never appears in the page title, metadata or link-preview tags. Sessions with no occasion (pre-deploy sessions, R35) show today's join screen unchanged.
- **R13** **Progress counts in groups (D7, D18, D19):** in a group session, the done screen and the swipe screen both show:
  - "x of N here" while the group isn't full;
  - "y of N finished", where y is how many participants have finished the current round. The count restarts at 0 when round 2 starts.

  On the done screen the counts update within 5 seconds, as the done screen does today. On the swipe screen they're refreshed on every page load and with every swipe reply, and nothing polls (D24, live-match R16 unchanged). A person who pauses sees the count from their last swipe or load. No screen shows which participants have joined, picked or finished. Picked counts show only as R33 says. Pairs keep today's done and swipe screens, with no counts. Solo shows no counts.
- **R14** Nobody can leave a session or be removed from it, and N can't change. A group that never fills, or where someone never finishes, gets no results; it expires after 7 days like any session (D4).
- **R15** **Solo:** the creator goes from Where straight to the picks screen. A solo session never shows its creator a start screen, share link, nudge, join screen or counts. It has no round 2 and no live match, and its results show as soon as the creator finishes swiping (R21).
- **R16** **Start and done screens for N ≥ 2:** the start screen (async-swipe R1) shows on reopen before picking while the group isn't full. While the group isn't full, the done screen and the places waiting screen (`waiting_pool`, real-places R13) show the share link (Copy link, Share). Once it's full, they show the status line and the nudge instead. The "Getting your cards ready…" screen (`waiting_picks`) keeps today's content, with no share link and no counts. In groups, these screens use the group copy (*Proposed copy*), and the R13 and R33 counts show alongside. For pairs this is exactly today's behaviour and copy.

### C. Matching and results
- **R17** **Match rule (D3):** a card is a match when its like count is at least T(N) (*Terms*). The share (0.7) is one constant in the pure core rules; changing it changes this spec and principle 2, so it needs the user's OK. The constant must be greater than 0.5 and at most 1, and an automated test checks this (D20). Any value in that range keeps pairs at 2 of 2 and makes every match a majority.
- **R18** Results unlock only when the group is full and every participant has finished (D4). "Finished" means: round 1 if it had a match, round 2 otherwise, or the shared deck or pool. Until then, nothing anyone sees depends on anyone else's swipes, except the pair live match (R27) and the counts (R13, R33).
- **R19** **Near-misses (D5):** when there are no matches and N ≥ 2, near-misses are the cards with the highest like count, among cards liked by at least one person. All of them are below T(N) by definition. They're shown with no counts and no names, with "Swipe again". In groups, the footnote under them reads "Some of you liked each of these." (*Proposed copy*). For pairs this is exactly today's "exactly one liked" rule, with today's footnote. If nobody liked anything, results say so and show only "Swipe again".
- **R20** Results never show how many people liked a card, who liked it, who passed, whether a match was unanimous, or which deck or round it came from (D21). Everyone sees the same lists in the same order (deck or pool order, then as async-swipe A1).
- **R21** **Solo results (D10)** list the cards the creator liked, in deck or pool order, under the solo heading (*Proposed copy*). With no likes, they say so and offer "Swipe again". There are no near-misses.
- **R22** The results nudge (async-swipe R17) shows only to the participant who finished last among everyone, judged by finish times only. In groups it uses the group button label and today's message (*Proposed copy*). Solo has no nudge.
- **R23** In groups, the matches heading reads "Your group said yes to:" (D21), which doesn't claim that everyone said yes. Pairs keep "You both said yes to:".

### D. Curated sessions (no built pool): rounds
- **R24** Round 1 is unchanged: each participant swipes their own 5-card deck. The system decides between results and round 2 only once everyone has finished round 1. There's a round-1 match when some card's round-1 like count is at least T(N).
- **R25** **Round 2 for groups (D9):** if there's no round-1 match, each participant's round-2 cards are every card in any other participant's deck that they haven't swiped. They're ordered by those participants' join order and then by deck order, with duplicates shown once. Finishing, the empty round 2 and the round-2 screen line follow async-swipe R9 and R10. Matches and near-misses are computed over the union of all decks. For pairs, round 2 is exactly today's.
- **R26** In any round, the group done screen shows "Not everyone has finished yet." with the R13 counts. It never says who, or which round any one person is in. The round-2 swipe screen shows the restarted count (R13).

### E. Live match
- **R27** **Pairs** keep today's live match unchanged (live-match R1 to R16, async-swipe R19, real-places R31). **Groups of 3 or more and solo sessions have no live match (D6).** In those sessions, the reply to a swipe must never depend on anyone else's answers. The server must not read any other participant's swipe while handling a swipe.

### F. Places sessions (resolved area)
- **R28** The pool is decided exactly once, starting when every participant's picks are stored, which requires the group to be full. In a solo session it starts when the creator's picks are stored. The 10-second and 20-second rules of real-places R24 count from the moment the last participant's picks are stored.
- **R29** **Searches (D8):** at most 3 place searches per pool, for every N. They're chosen in this order until 3 are chosen:
  1. the shared kind chosen by the most people (ties in a random order fixed per session). A kind is **shared** when at least min(2, N) people chose it among their chips. So in a solo session the person's own kinds count, and in a group where nobody shares a kind, this step chooses nothing;
  2. each person's stored query, one search each, in a random order fixed per session;
  3. the other kinds, by how many people chose them;
  4. the remaining kinds, rotating across people.

  Identical searches are made once.
- **R30** The ranking call (real-places R19) sends each person's chip names and stored raw free text, labelled only "person 1" to "person N" in a random order fixed per session. It sends nothing else new, and it's still one call per pool.
- **R31** **Fairness (D8):** let k = min(3, ⌊8 / N⌋): 3 for N = 2, 2 for N = 3 or 4, and 1 for N = 5 or 6. If a person has at least k eligible candidates serving them, they must be served by at least k of the 8 cards. A card can serve several people. Solo has no fairness rule.
- **R32** The pool has exactly 8 cards for every N, with no round 2, as today. Its matches and near-misses follow R17 and R19.
- **R33** The places waiting screen (real-places R13) shows the share link while the group isn't full. Once it's full, groups see "Not everyone has picked yet." and the nudge, and pairs see today's copy. Groups also see "x of N here" while the group isn't full, and "y of N picked" (D22), where y is how many participants' picks are stored. The counts update within 5 seconds, as the waiting screen does today. They never say who. Solo goes from picks straight to the pool waiting screen and then to card 1.
- **R34** Each participant's raw free text and query are stored and erased exactly as real-places R10 and R11 say, for each of the N participants. If a group waits for a late picker, the earlier pickers' texts stay stored until the pool is decided, or until the cleanup after expiry (at most 7 days plus up to a day, unchanged).

### G. Existing sessions, pairs and Swipe again
- **R35** Sessions created before deploy are pairs with no setup answers. They behave exactly as today on every screen, with today's copy, including the join screen. They show no summary line.
- **R36** A new pair session behaves exactly as today except for the summary line (R8), the occasion on the join screen (R12) and Swipe again (R37). The screens, copy, rules, round 2, live match and pool are unchanged.
- **R37** **Swipe again (D13):** "Swipe again" (and "Start a new one" from results) opens the setup at Occasion, pre-filled with the old session's answers. Each pre-filled answer shows as selected and can be changed, and Where is pre-filled with the stored area text (D23).
  - Confirming creates a new session, with the person who tapped as its creator.
  - If the area text is unchanged, the stored area is reused under real-places R32 and R48. If it was edited, it's resolved again under real-places R3.
  - From a pre-deploy session, only Where is pre-filled.
  - If the old session was a places session that fell back to curated, Where is still pre-filled with its stored area text (D25). A session that never had an area (real-places R4) pre-fills nothing in Where.
  - Only the participant who tapped receives the pre-filled answers. The server reads them afresh for that participant each time Swipe again is tapped, and they're never put in a URL (R7).
  - The open setup isn't kept across a reload: reloading returns to the old session's results, and tapping Swipe again pre-fills again (D14).
  - "Start a new one" from the expired, not-found and full screens opens an empty setup.

### H. Privacy, cost, housekeeping and slicing
- **R38** The feature collects nothing typed, and no names, contact details, dates, location beyond today's area, or accounts. It adds no dependency, env var, hosted service, cookie or analytics event.
- **R39** Failures are logged only through fixed `logEvent` names. No log, error message or analytics event contains an answer, a group size together with a session, a count, or anything about who joined.
- **R40** Cost limits per session:
  - at most N free-text calls (one per participant, unchanged per person);
  - for a places session, at most 1 area lookup at create, 3 place searches and 1 ranking call. A Swipe again with an edited area makes 1 new lookup;
  - details and photo fetches as real-places R40 per participant view, so up to N times a pair's per-session total.

  Spend stays capped only by the OpenAI budget and Google Cloud quotas.
- **R41** Visitors, participants of other sessions, and anyone on an expired or unknown link still can't see session data beyond the occasion on the join screen (R12). They can't trigger any Google or OpenAI call (real-places R35, core-loop R5).
- **R42** Occasion, group size and time window are deleted with the session (7-day expiry plus the daily cleanup).
- **R43** The PR that ships each part must update CLAUDE.md for that part:
  - principles 2, 3 and 4 and *Roles*, with the wording in *Proposed copy* (in PR 2);
  - *Current status*;
  - the architecture notes on roles, `unique(session_id, role)`, `resolveView`, `computeResults`, `rounds.ts`, `isLiveMatch` and the pool build.

  It must also add a dated history line, naming what this spec changes, to: core-loop (R4, R5, R12 to R15), async-swipe (R8 to R17, R24), live-match (R15 for groups) and real-places (R13, R15, R17, R19, R21, R24, R32).
- **R44** **Slices (D16).** PR 1 ships R1 to R9, R12, R35 to R39 and R42: the setup questions, summary line, occasion on the join screen and pre-filled Swipe again. In PR 1 every session is a pair, and Who's coming isn't shown (D17). The setup is Occasion, When and Where, and N is 2. A create request carrying any group size is rejected. PR 2 ships the rest, adds the Who's coming screen, and changes the step indicator to 4 steps.

## Changes to earlier specs (for N ≠ 2 only, except where noted)
| Earlier rule | Change |
|---|---|
| core-loop R4, R5 (one guest; exactly 2 participants) | up to N − 1 guests; full at N (R10, R11) |
| core-loop R12 to R14, async-swipe R11 (match = both liked; near-miss = exactly one) | like count ≥ T(N); near-misses = top like count below it (R17, R19). Same results for pairs |
| core-loop R15, real-places R32 (Swipe again creates a session at once) | **all new sessions, pairs included:** opens the pre-filled setup (R37) |
| join screen (core-loop R4, today's copy) | **all sessions with an occasion, pairs included:** shows the occasion (R12) |
| async-swipe R8 to R10 (round 2 = the other's deck) | union of others' unseen cards (R25) |
| async-swipe R13 to R17 (done screen, nudges, finished last) | group copy, joined and finished counts, last of N (R13, R16, R22, R26) |
| async-swipe R14, live-match R5 (no progress shown, never while swiping) | groups: joined and finished counts on the done and swipe screens (R13) |
| live-match R15 (applies to every session) | pairs only (R27) |
| real-places R13, R15, R17, R19, R21, R24 | N people (R28 to R33) |

## Impact on existing code (non-binding notes for the senior-developer)
- **`resolveView`** (the security boundary): `join` / `full` are decided by the joined count against N, instead of "guest exists". "Other finished" becomes "everyone finished", and the share and done screens switch on group full. Solo needs its own path (no share, no join). It must stay a pure function, with N and the participant list as inputs. In groups only, the done and swipe views need the joined and finished counts, the places waiting view needs the picked count, and the swipe reply carries the current counts (D24). Pairs get none of these.
- **`computeResults`, `hasRound1Match`, `round2Cards`, `unionDecks`, `isLastFinisher`, `deriveSessionState`, `needsLikes`:** these assume exactly two people today. They need N-person versions with a threshold, and the output for N = 2 must equal today's (a property test is the natural check). The share constant lives in `src/lib/core`.
- **`isLiveMatch` / `handleSwipe`:** unchanged for pairs. For N ≠ 2 they must skip the other-participant read entirely (R27).
- **Schema:** the current 2-person guard is `participants.role in ('creator','guest')` with `unique(session_id, role)`. `insertGuest` relies on that constraint's name to detect a lost race. A capacity rule (one creator, at most N rows per session) must be enforced atomically in the database. Sessions gain group size (default 2 for existing rows), occasion and time window.
- **Join view:** it gets the occasion only. It must not receive any other session field.
- **Pool build / ranking:** the `rank.ts` prompt labels, the R17 search plan and the fairness rule in `pool.ts` are all pair-specific.
- **Copy:** the done, nudge, waiting, join and results-heading copy is written for "them" or "both". Group copy is new, and pair copy must stay byte-identical (existing copy tests).
- **Landing and Swipe again:** `create-form.tsx`, `createSession` and the results Swipe again form all change. Area-autocomplete (PR #12) changes the same field and merges first (D27). Build the Where step on top of it.
- **Polling:** the waiting screens' 5-second poll is per participant, so a session has N pollers instead of 2.

## Cost and latency with N people
| Per session | Solo | Pair (today) | 4 | 6 |
|---|---|---|---|---|
| Per-person OpenAI calls (one at each submit, ≤ 3 s each, in that person's own request) | 1 | 2 | 4 | 6 |
| Google Text Search (places) | ≤ 3 | ≤ 3 | ≤ 3 | ≤ 3 |
| OpenAI ranking (places) | 1 | 1 | 1 | 1 |
| Place Details (≈ 8 cards + up to 8 result rows per person, more on reloads) | ≈ 16 | ≈ 32 | ≈ 64 | ≈ 96 |
| Waiting-screen polls (every 5 s per waiting person) | 0 | ≤ 2 | ≤ 4 | ≤ 6 |

Pool-build latency is about the same as a pair's: the ranking prompt grows by up to 4 × 200 characters of free text. The real delay in a group is waiting for the slowest person to join and pick (D4). Place Details costs about 6 × a Text Search (CLAUDE.md), so details are the main Google cost, and they grow linearly with N.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Occasion (one of a fixed list) | creator, setup | participants (summary line); **anyone with the link while the group isn't full** (join screen) | deleted with the session |
| Group size N (1 to 6) | creator, setup | participants (summary line, counts); visitors learn only "not full" or "full" | deleted with the session |
| Time window (start and end, or none) | creator, setup | participants (summary line) | deleted with the session |
| Joined count, finished count (groups) | derived | participants, on the done and swipe screens | not stored separately |
| Picked count (places groups) | derived | participants, on the places waiting screen | not stored separately |
| Pre-filled answers on Swipe again | the old session | only the participant who tapped Swipe again, in their browser | browser memory only; gone on reload |
| Area, picks, free text, query, decks, swipes, pool | as today | as today; up to 6 participants now see the area | as today |
| Each person's free text in the ranking call | as today, × N | OpenAI (labelled person 1 to N) | OpenAI up to 30 days (principle 5 exception) |

## Privacy & safety review
1. **No personal data:** complies.
   - Occasion and time window come from fixed lists or 30-minute steps. They're never typed, and carry no date and no name. "Birthday" with no date and no name doesn't identify anyone.
   - The occasion is shown to anyone holding the link before the group is full (D12). A forwarded or leaked link therefore tells strangers, for example, that this is a "Date". That's a fixed label with nothing identifying. It stays out of titles, metadata and link previews (R12). Link-preview bots that fetch the page could still read it from the HTML. The time window and area are never shown to visitors.
   - Together with the area, a time window says roughly where and when a group will be. Only participants see it, it never goes to third parties or analytics, and it's deleted with the session (R7 to R9, R42).
   - The free-text exceptions are unchanged per person, but now cover up to 6 people per session (R34).
2. **Nobody sees the other person's individual swipes:** **must be amended** (wording in *Proposed copy*). Only cards liked by at least 70% of the session (T(N)) are matches. They're shown with no counts, no names and no unanimity marker. Near-misses are unattributed and have no counts (R17, R19, R20).
   - **Impact of the 70% rule (D3):** in groups of 4 to 6, a match can include one person's pass. A match no longer means everyone said yes, so whoever passed a matched card may feel pressure to go along. Nobody learns who passed. A person who passed a matched card learns that at least T(N) of the others liked it. For pairs and groups of 3, a match is still unanimous.
   - **Collusion:** people who compare their own swipes outside the app can deduce more about the rest. In a group of 3, for example, two people who both liked a non-match know the third passed it. This already holds for a pair, and groups widen it. Showing no counts limits it.
3. **Results only after both finish:** **must be amended** to "after everyone finishes" (R18).
   - Exception (a), live match, applies to pairs only (D6, R27). Groups get no early signal about any card.
   - Exception (b), the swap round, now tells everyone there was no match yet (R25).
   - **New exception (c), progress counts (D7, D18, D19, D22; R13, R33):** in groups, the done screen and the swipe screen show how many have joined and how many have finished the current round. The places waiting screen shows how many have picked. This is progress information that principle 3, async-swipe R14 and live-match R5 used to forbid. It shows no names and nothing about anyone's answers.
     - In a small group it can still single someone out. In a group of 3, two friends who are both done and see "2 of 3 finished" know exactly who is slow. The picked count does the same for whoever hasn't picked.
     - **Extra pressure while swiping (D19):** people still swiping see others finish in real time ("4 of 5 finished"). That can push them to rush through their cards, or to like cards just to get done, instead of answering honestly. That weakens the "say no without pressure" goal of principle 2.
     - The restart at 0 in round 2 (D18) tells everyone that round 2 has started, which they already learn from the round-2 screen.
4. **Links are unguessable and a session has exactly 2 people:** **must be amended** to "exactly the number of people chosen at create, 1 to 6" (R10, R11). Links stay unguessable (unchanged). A larger N keeps a forwarded link joinable for longer, by more strangers, and a visitor now sees the occasion (D12).
5. **Short retention:** complies. The new fields are deleted with the session (R42), and the pre-filled Swipe again answers live only in the tapper's browser (R37). After a places fallback, real-places R23 stops showing the area on that session's screens, but Swipe again still sends its text to the participant who tapped (D25). Every participant already saw it on the picks screen, and it's still deleted with the session. The per-person free-text retention window is unchanged. In a group, though, the earlier pickers' texts may stay until the 7-day expiry if someone never picks (R34), which is also true for a pair today.
6. **Server-only data access:** complies. The only new things that reach the browser are the summary line, the counts and the Swipe again pre-fill (all for participants only, rendered or sent by the server), and the occasion on the join screen.
7. **Analytics is cookieless and URL-masked:** complies if R7 holds. No answers go in URLs, and the setup screens must not be distinct URLs that reveal an answer (for example, `/new?occasion=birthday` would leak it to analytics).

Abuse scenarios considered:
- **Stranger joins via a forwarded link:** with N up to 6, a link stays open until the group fills. Before joining, a stranger sees the occasion. After joining, they see the area, time window, counts and the group's results. Mitigation in this slice: links are unguessable, the join screen shows only the occasion, and the joined count tells participants whether more people have joined than expected. There's no removal (R14); the creator can start a new session. Removal is listed under *Later*.
- **Locating or stalking someone:** the area, plus the time window, plus "Date" tells participants roughly where and when. A visitor learns only the occasion. The area and time never reach visitors, URLs, share messages or analytics (R7, R8, R12). There's no exact address (real-places R3) and no date.
- **One person takes several spots** (from several browsers) to reach the 70% threshold alone, block it, or deduce someone's swipes: possible without accounts, and recorded as a known limitation. The group filling up stops it. In a group of 6, two sock-puppet spots plus the person's own make 3 of the 5 likes a match needs.
- **Pressure and retaliation in a group:** a single pass no longer blocks a match in groups of 4 to 6, so a dissenter can be outvoted, but stays anonymous (R20). The finished and picked counts, including the live count on the swipe screen, put pressure on whoever is slow (principle 3). There's no live match in groups, so nobody gets early hints about others' likes.
- **Catfishing / fake profiles:** not applicable, since there are no profiles or names.
- **Sharing someone's data without consent:** participants could screenshot the summary line or results, but the summary carries no personal data.
- **Solo session link shared:** anyone who opens it sees "full", with no occasion (R10, R15).

## Known limitations
- A group that never fills, or where one person never finishes, never sees results (D4).
- Colluding participants, or one person holding several spots, can deduce more about others' swipes as N grows.
- In groups of 4 to 6, a match can include someone's pass (D3).
- The finished and picked counts can single out the slowest person in a small group, and the live count can rush people while they swipe (D7, D19, D22).
- Up to N times a pair's Google details spend per session (R40).

## Acceptance tests
### Setup
- **AT1** (R1, R2, R3, R4, R5) Given the landing page, When the creator taps Start, "Birthday", "Double date" and "Night out", enters "Pune" on Where and confirms, Then a session is created with occasion Birthday, group size 4 and time 7 PM to 1 AM, and each tap moved to the next screen with no Next button. PR 1 checks this without the "Double date" tap, since Who's coming is hidden there, and creates a pair (R44, AT67). PR 2 checks the full test.
- **AT2** (R2) Given the creator is on When, When they tap Back twice, Then Occasion shows with "Birthday" selected; tapping it again keeps the later answers until they're changed.
- **AT3** (R2) Given a keyboard-only user, When they tab through the Occasion screen and press Enter on a tile, Then that tile is chosen and focus moves to the next screen's question; a screen reader announces the question and the tile labels.
- **AT4** (R4) Given Who's coming, When the creator taps A group, Then a − / + control shows 3; − at 3 does nothing, + stops at 6, and confirm stores the number shown.
- **AT5** (R5) Given Pick my own, When the creator chooses 9:00 PM to 2:00 AM, Then it's accepted as a 5-hour window across midnight.
- **AT6** (R5) Given Pick my own, When the creator chooses 7:00 PM to 7:30 PM (30 min), 7:00 PM to 7:00 PM, or 7:00 AM to 7:30 PM (12.5 h), Then each shows the inline time error and stays on When. 7:00 PM to 8:00 PM (1 h) and 7:00 AM to 7:00 PM (12 h) are accepted.
- **AT7** (R5) Given When, When the creator taps Not sure yet, Then the session is created with no time window, and the summary line leaves out the time.
- **AT8** (R6) Given a forged create request with occasion "wedding", group size 0, 7 or 2.5, or a 13-hour window, When it reaches the server, Then no session is created, no Google or OpenAI call is made, and the generic error shows with the answers kept.
- **AT9** (R6) Given the creator is on Where with answers chosen, When they reload the page, Then the setup starts again at Occasion with nothing selected.
- **AT10** (R7) Given production analytics, When a creator goes through every setup screen and creates a session, Then no URL, title, metadata or analytics payload contains an occasion, group size or time, and the URL never changes in a way that encodes an answer.
- **AT11** (R8) Given a session with answers, When a participant opens the start, picks, waiting, done and results screens, Then each shows the summary line; When anyone opens the full, expired or not-found screen, Then it shows none of the answers.
- **AT12** (R8) Given a created session, When any request tries to change the occasion, group size or time, Then nothing changes.
- **AT13** (R9) Given two places sessions with identical picks, area and seeds but different occasions and time windows, When the pools are built, Then the OpenAI and Google requests are byte-identical and contain no occasion, size or time.

### Joining, progress and group size
- **AT14** (R10, R11) Given a session with N = 4 and 2 joined, When a new browser taps Join, Then it becomes a participant; When a fifth browser opens the link after the 4th has joined, Then it sees "This session is full" with no occasion and no session data.
- **AT15** (R11) Given N = 4 with 3 joined, When two browsers tap Join at the same moment, Then exactly one becomes a participant, the other sees full, and the session has 4 participants.
- **AT16** (R11) Given a guest already in the session, When they tap Join again from an old tab, Then they keep one spot and land on their current screen, and the joined count doesn't change.
- **AT17** (R10, R15) Given a solo session, When anyone other than the creator opens the link, including right after create, Then they see full, with no occasion.
- **AT18** (R12) Given an N = 6 Birthday session with 1 joined, When a visitor opens the link, Then the join screen shows "🎂 Birthday" and the group join line, and no time, area, size or count. The page title, metadata and link-preview tags don't contain "Birthday".
- **AT19** (R12, R35) Given a pre-deploy session, When a visitor opens the link, Then the join screen is byte-identical to today's.
- **AT20** (R12) Given a new pair Date session, When a visitor opens the link, Then the join screen shows "💘 Date" together with today's pair join line.
- **AT21** (R13, R16) Given N = 4 with 3 joined, where the creator has finished round 1 and the others haven't, When the creator sees the done screen, Then it shows "3 of 4 here", "1 of 4 finished" and the share link, with no names.
- **AT22** (R13) Given N = 4, all joined, with 2 finished, When a third participant finishes, Then the open done screens show "3 of 4 finished" within 5 seconds, without a refresh.
- **AT23** (R13) Given N = 5 with 4 joined and 1 finished, When a participant opens the swipe screen, Then it shows "4 of 5 here" and "1 of 5 finished". When another participant finishes and this person then swipes a card, Then the reply updates the screen to "2 of 5 finished". No name is shown.
- **AT23a** (R13) Given N = 4 on the swipe screen showing "1 of 4 finished", When two others finish while this person doesn't swipe, Then no request is made from the swipe screen and it still shows "1 of 4 finished"; When the person reloads or swipes, Then it shows "3 of 4 finished".
- **AT23b** (R13) Given a pair, When either person is on the swipe or done screen, Then it's identical to today's, with no count; given a solo session, Then no count shows anywhere.
- **AT24** (R13, R25) Given a curated N = 3 session with no round-1 match, When round 2 starts and one person has finished round 2, Then the done screen shows "1 of 3 finished", counting round-2 finishes only.
- **AT25** (R14) Given N = 3 where one guest never joins, When the other two finish, Then both see the done screen with "2 of 3 here" and the share link until expiry, and after 7 days everyone sees expired.
- **AT26** (R15) Given the creator chose Just me, When they confirm Where, Then they go straight to picks, and see results as soon as they swipe their last card. No share link, nudge, count, round 2 or pop-up appears at any point.
- **AT27** (R16, R26) Given N = 4 with all 4 joined and the caller finished, When they see the done screen, Then it shows "Not everyone has finished yet.", the finished count and the nudge, with no share link and no joined count.

### Matching and results
- **AT28** (R17) Given one card with each like count, When everyone has finished, Then it's a match exactly in these cases: N = 2 with 2 likes (not 1); N = 3 with 3 (not 2); N = 4 with 3 or 4 (not 2); N = 5 with 4 or 5 (not 3); N = 6 with 5 or 6 (not 4).
- **AT29** (R17) Given the core tests, When the share constant is set to 0.5, 0 or 1.1, Then the constant check fails; at 0.75 the thresholds become 2, 3, 3, 4 and 5, and pairs still need 2 of 2.
- **AT30** (R18) Given N = 4 with 3 finished and the 4th mid-deck, When the 3 open the link, Then they see the done screen, and nothing on it depends on anyone's swipes.
- **AT31** (R19) Given N = 4 with no card at 3 or more likes, where Y and Z have 2 likes and W has 1, When all finish, Then the near-misses are Y and Z (not W), shown without counts, with Swipe again.
- **AT32** (R19, R36) Given any pair session (pre-deploy or new) and the same swipes as today's test fixtures, When results are computed, Then matches and near-misses equal today's output exactly.
- **AT33** (R19) Given N = 3 where nobody liked anything, When all finish, Then results say nothing was liked and offer only Swipe again.
- **AT34** (R20, R23) Given N = 5 where card X has 5 likes and card Y has 4, When results show, Then X and Y are listed under the group matches heading, with no count, no unanimity marker and no names, identical for all five.
- **AT35** (R21) Given a solo session where the creator liked 3 of 8 cards, When they finish, Then results list those 3 in pool order under "Your picks"; with 0 liked they show the solo empty copy and Swipe again.
- **AT36** (R22) Given N = 3 where C finished last, When each opens results, Then only C sees "Tell everyone the results are in", which shares "Our results are in:" and the link.

### Curated rounds
- **AT37** (R24) Given a curated N = 4 session where card X is in 3 decks and all 3 of those people liked it, When all finish round 1, Then everyone sees results with X as a match, and there's no round 2.
- **AT38** (R25) Given a curated N = 3 session with no round-1 match and decks A = {1,2,3,4,5}, B = {4,5,6,7,8}, C = {8,9,10,11,12}, When round 2 starts, Then A's round-2 cards are 6,7,8,9,10,11,12 (B's order, then C's, with 8 once), and matches and near-misses are computed over cards 1 to 12.
- **AT39** (R25) Given a curated N = 3 session where one participant's round 2 is empty, When round 2 starts, Then that participant has finished round 2 at once and sees the done screen.
- **AT40** (R25, R36) Given a curated pair session, When round 2 starts, Then each person's round-2 cards are exactly today's (the other's deck minus their own).
- **AT41** (R26) Given N = 3 in round 2 where the caller has finished, When they see the done screen, Then it shows "Not everyone has finished yet." and the count, and no round or name.

### Live match
- **AT42** (R27) Given N = 3 where A and B liked X, When C likes X, Then C gets no pop-up, and the reply is byte-identical to a like nobody else made.
- **AT43** (R27) Given N = 4 or a solo session, When a swipe is handled, Then the server reads no other participant's swipe (checked with a fake data layer).
- **AT44** (R27, R36) Given a pair, When the second person likes a card the first already liked, Then today's pop-up shows with today's copy.

### Places
- **AT45** (R28, R33) Given a places session with N = 4 where 3 have picked and the 4th hasn't joined, When anyone loads the page, Then no Google search or ranking call is made, and the 3 see the places waiting screen with "3 of 4 here", "3 of 4 picked" and the share link, with no names.
- **AT46** (R28) Given a places solo session, When the creator submits picks, Then the pool is built and they reach card 1 of 8 without any share or nudge screen.
- **AT47** (R28) Given N = 4 where the 4th person's picks are stored at time t and the build is cut off, When a participant loads the page at t + 21 s, Then the session falls back without calling Google or OpenAI again, and all four free texts and queries are erased.
- **AT48** (R29, R40) Given N = 6 where all 6 have stored queries, When the pool builds, Then at most 3 searches are made, each containing exactly one query or kind terms only, and there's at most 1 ranking call.
- **AT49** (R30) Given N = 4, When the ranking call is made, Then it labels people "person 1" to "person 4" in a session-fixed random order, and contains no query, area, place ID or participant identifier.
- **AT50** (R31) Given each person has at least k eligible candidates serving them, When the pool is decided, Then each person is served by at least k of the 8: k = 2 for N = 4, k = 1 for N = 5, k = 3 for N = 2 (unchanged).
- **AT51** (R32) Given a places N = 5 pool where card X has 4 likes and no card has 5, When all finish, Then X is a match.
- **AT52** (R33) Given N = 3 with everyone joined, where the caller has picked, When they see the places waiting screen, Then it shows "Not everyone has picked yet.", "1 of 3 picked" and the nudge; When a second person picks, Then the open screen shows "2 of 3 picked" within 5 seconds. A pair's places waiting screen shows today's copy and no count.
- **AT53** (R34) Given N = 3 where 2 have picked with free text and the 3rd never picks, When the session expires and the daily cleanup runs, Then both stored texts and queries are erased.

### Existing sessions, Swipe again
- **AT54** (R35) Given a session created before deploy, When either participant or a visitor opens it at any stage, Then every screen and its copy are identical to today's, with no summary line and no error.
- **AT55** (R36) Given a new pair session, When both go through picks, swipes, live match, round 2 and results, Then every screen's copy equals today's, except the summary line and the occasion on the join screen.
- **AT56** (R37) Given the results of an N = 4 Birthday, Night out session in Pune, When a guest taps Swipe again, Then the setup opens at Occasion with Birthday, 4 and Night out selected and "Pune" in Where; confirming without changes creates a new session with those answers and the guest as creator, reusing the stored area with no Google lookup when the bounds are at most 20 days old.
- **AT57** (R37) Given the pre-filled setup from Swipe again, When the person changes Who's coming to 6 and edits the area to "Mumbai", Then the new session has N = 6 and Mumbai is resolved with one lookup.
- **AT58** (R37) Given the pre-filled setup is open from Swipe again, When the person reloads, Then they're back on the old session's results with the setup closed; tapping Swipe again opens it pre-filled again from the server, and at no point was an answer in the URL.
- **AT58a** (R37) Given a places session that fell back to curated, When a participant reaches results and taps Swipe again, Then Where is pre-filled with the stored area text. Given a session created with no area, When Swipe again is tapped, Then Where is empty.
- **AT59** (R37) Given the results of a pre-deploy session, When someone taps Swipe again, Then only Where is pre-filled.
- **AT60** (R37) Given the expired screen, When someone taps Start a new one, Then an empty setup starts at Occasion.

### Privacy, cost, access, slicing
- **AT61** (R38) Given each build PR, When its diff is reviewed, Then it adds no dependency, env var, hosted service, cookie or analytics event, and no text input in the setup.
- **AT62** (R39) Given any create, join or pool failure, When the server logs are inspected, Then they contain only fixed `logEvent` names, with no answers, counts, sizes linked to a session, or join details.
- **AT63** (R40) Given an N = 6 places session run end to end with no reloads, When requests are counted, Then there are 6 free-text calls, 1 area lookup, at most 3 searches and 1 ranking call, and details fetches within real-places R40 per participant.
- **AT64** (R41) Given a participant of another session, or a visitor on a full N = 4 session, When they request the card or photo routes or post a swipe, Then they get not-found or the visitor reply, and no Google or OpenAI call is made.
- **AT65** (R42) Given a session expired for over a day, When the daily cleanup runs, Then its occasion, group size and time window are deleted with it.
- **AT66** (R43) Given each build PR, When CLAUDE.md and the core-loop, async-swipe, live-match and real-places specs are read, Then the parts that PR shipped are documented; after PR 2, principles 2 to 4 and *Roles* match *Proposed copy*, and each spec has a dated history line naming the changed requirements.
- **AT68** (R10, R16, R19) Given a group of 4, Then:
  - the start screen reads "Send this to the people you're deciding with.";
  - the done screen while not full reads "You're done. Now send this to the people you're deciding with.";
  - both done-screen states show "Come back to this link on this browser to see the results.";
  - the places waiting screen while not full reads "Nice, you've picked. Now send this to the people you're deciding with.";
  - both places waiting states show "Your cards appear once everyone has picked. Come back to this link on this browser.";
  - near-misses carry "Some of you liked each of these.";
  - a visitor on the full session sees "This session is full.".

  Given the same screens in a pair, Then every string equals today's. Given a solo places session, Then the pool wait shows "Getting your cards ready…".
- **AT69** (R29) Given a group of 3 where no kind is chosen by 2 or more people, When the pool's searches are planned, Then step 1 chooses nothing and the first search is a stored query. Given a solo session, Then step 1 chooses one of the person's own kinds.
- **AT67** (R44) Given PR 1 deployed, When a creator goes through the setup, Then they see Occasion, When and Where ("1 of 3" to "3 of 3"), no Who's coming, and every new session is a pair; a forged create request with any group size field is rejected, and no screen shows a count.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1 |
| R2 | AT1, AT2, AT3 |
| R3 | AT1 |
| R4 | AT1, AT4 |
| R5 | AT1, AT5, AT6, AT7 |
| R6 | AT8, AT9 |
| R7 | AT10 |
| R8 | AT11, AT12 |
| R9 | AT13 |
| R10 | AT14, AT17, AT68 |
| R11 | AT14, AT15, AT16 |
| R12 | AT18, AT19, AT20 |
| R13 | AT21, AT22, AT23, AT23a, AT23b, AT24 |
| R14 | AT25 |
| R15 | AT17, AT26 |
| R16 | AT21, AT27, AT68 |
| R17 | AT28, AT29 |
| R18 | AT30 |
| R19 | AT31, AT32, AT33, AT68 |
| R20 | AT34 |
| R21 | AT35 |
| R22 | AT36 |
| R23 | AT34 |
| R24 | AT37 |
| R25 | AT24, AT38, AT39, AT40 |
| R26 | AT27, AT41 |
| R27 | AT42, AT43, AT44 |
| R28 | AT45, AT46, AT47 |
| R29 | AT48, AT69 |
| R30 | AT49 |
| R31 | AT50 |
| R32 | AT46, AT51 |
| R33 | AT45, AT52 |
| R34 | AT47, AT53 |
| R35 | AT19, AT54 |
| R36 | AT32, AT40, AT44, AT55 |
| R37 | AT56, AT57, AT58, AT58a, AT59, AT60 |
| R38 | AT61 |
| R39 | AT62 |
| R40 | AT48, AT63 |
| R41 | AT64 |
| R42 | AT65 |
| R43 | AT66 |
| R44 | AT67 |

## Fixed lists (v1, D15; the issue leaves the final lists open)
- **Occasions:** 💘 Date · 🍻 Night out with friends · 🎂 Birthday · 🧭 Solo adventure · 🏡 Family time · 🛋️ Just hanging out.
- **Who's coming:** 🙋 Just me (1) · 👯 The two of us (2) · 💑💑 Double date (4) · 🎉 A group (3 to 6).
- **When (predefined blocks):** each block is one `PickTile` label (D26): 🥞 "Brunch o'clock · 11 AM – 2 PM" · ☀️ "Lazy afternoon · 2 PM – 6 PM" · 🍝 "Dinner and a bit · 7 PM – 10 PM" · 🌙 "Night out · 7 PM – 1 AM" · 🦉 "What's a curfew? · 9 PM – 3 AM" · 🤷 "Not sure yet" · ✏️ "Pick my own".

## Proposed copy
- Occasion screen: "What's the occasion?"
- Who's coming screen: "Who's coming?"; the group confirm button reads "That's us".
- When screen: "When are we doing this?"; the Pick my own labels are "From" / "Until", and the confirm button reads "Lock it in".
- Time error: "Pick between 1 and 12 hours."
- Create error (generic): today's "Something went wrong. Try again?" (unchanged).
- Summary line: "🎂 Birthday · 4 people · 7 PM – 1 AM"; solo: "🧭 Solo adventure · Just you · 2 PM – 6 PM"; no time: "🍻 Night out with friends · 2 people".
- Join screen occasion: "🎂 Birthday" shown above today's join heading. Group join line: "Pick what you're into, swipe a few ideas; you'll only see what most of you like." Pairs keep "…what you *both* like."
- Joined count: "2 of 4 here". Finished count: "1 of 4 finished". Picked count (places waiting): "1 of 4 picked".
- **PR 2 group copy (D28).** Pairs keep every string they have today. In groups:
  - Start screen title: "Send this to the people you're deciding with." (pairs: "…the person you're deciding with.")
  - Done screen, group not full: title "You're done. Now send this to the people you're deciding with."
  - Done screen, group full: title "You're done.", status line "Not everyone has finished yet.", and the "Nudge them" button (label unchanged).
  - Done screen, both states: "Come back to this link on this browser to see the results." (pairs: "…to see what you both liked.")
  - Places waiting, group not full: title "Nice, you've picked. Now send this to the people you're deciding with."
  - Places waiting, group full: title "Nice, you've picked.", status line "Not everyone has picked yet.", and the "Nudge them" button.
  - Places waiting, both states: "Your cards appear once everyone has picked. Come back to this link on this browser." (pairs: "…once they've picked too. …")
  - Full screen when N isn't 2 (solo and groups): "This session is full." (pairs: "This session already has two people.")
  - Near-miss footnote: "Some of you liked each of these." (pairs: "One of you liked each of these.") The near-miss title "No perfect match this time." and its subtitles are unchanged.
  - Round-2 line: today's "No match yet. Here are a few more ideas." (unchanged).
- **Solo:** the places pool wait reuses "Getting your cards ready…".
- Group nudges: done "I'm done, your turn:"; picked "I've picked, your turn:"; results "Our results are in:". These are today's messages, unchanged. Group results button: "Tell everyone the results are in" (pairs keep "Tell them the results are in").
- Group matches heading: "Your group said yes to:" (pairs keep "You both said yes to:").
- Solo results heading: "Your picks"; solo empty: "Nothing grabbed you this time."
- **CLAUDE.md principle 2 (proposed):** "**Nobody sees anyone else's individual swipes.** A card is a match when at least 70% of the session liked it, rounded up: 2 of 2, 3 of 3, 3 of 4, 4 of 5, 5 of 6 (one constant in `src/lib/core`, kept above 50%). Only matches are shown, with no counts, no names and no mark for unanimous ones, plus unattributed near-misses when there's no match. In groups of 4 to 6 a match can include someone's pass, but nobody learns who. That's what lets people say "no" without pressure. In a solo session the person sees their own likes."
- **CLAUDE.md principle 3 (proposed):** "**Results only after everyone finishes.** Three exceptions: (a) pairs only: when you like a card the other person has already liked, you're told it's a match for that card at that moment (live-match spec); groups of 3 or more and solo sessions have no live match; (b) if everyone finishes their own deck with no match, each then swipes the unseen cards from everyone else's decks, which tells everyone there was no match yet (async-swipe and plan-setup specs); (c) in groups of 3 or more, the done screen and the swipe screen show how many have joined and how many have finished the current round, and the places waiting screen shows how many have picked, never who (plan-setup spec). Seeing others finish while you swipe can rush you; that's an accepted cost. Nothing else is shown before everyone finishes, and the person who liked first sees nothing until results."
- **CLAUDE.md principle 4 (proposed):** "**Links are unguessable and a session has exactly the number of people chosen at create (1 to 6).** Nobody else can join once it's full. Before joining, a visitor sees only the occasion."
- **CLAUDE.md Roles (proposed):** "Creator: starts a session and answers the setup questions. Guest: one of up to N − 1 people who join via the link. Visitor: anyone else with a link; they see only the join screen (with the occasion), or the full, expired or not-found screens."

## Assumptions
- **A1:** The question screens come before the existing Where screen, which stays last and unchanged. (Accepted with D15/D16; not questioned.)
- **A3:** Any occasion can go with any group size, with no pre-selection. (Part of the accepted v1 lists, D15.)
(A2 and A4 to A16 became D2 to D16; A17 to A23 became D17 to D23; A24 became D24.)

## Open questions
Ordered by importance; ask one at a time.

None. All questions are answered (D1 to D24).

## History
- 2026-11-21 draft written (issue #13; user decision D1 to lift the 2-person limit now).
- 2026-11-21 revised with the user's answers to Q1 to Q15 (D2 to D16): the 70% match threshold, no live match in groups, joined and finished counts, the occasion on the join screen, pre-filled Swipe again, and two PRs. Seven new open questions were added.
- 2026-11-21 revised with the user's answers to the 7 follow-ups (D17 to D23). PR 1 hides Who's coming. The finished count restarts in round 2. Groups see the counts on the done and swipe screens. The match constant is limited to more than 0.5 and at most 1. Groups get a neutral results heading, a picked count on the places waiting screen, and Where is pre-filled on Swipe again. One new question was added: how fresh the swipe-screen count is.
- 2026-11-21 revised with D24: the swipe-screen counts refresh on page load and with each swipe reply, with no polling (R13, AT23a). No open questions remain.
- 2026-11-21 amended after planning, user-approved answers (D25 to D28): Swipe again pre-fills the area after a fallback; time tiles get one label each; PR #12 merges first; the PR 2 group copy is added.
  - Fixes: R16 names the places waiting screen rather than "Getting your cards ready…", and R8 names its screens. AT58 now matches a reload that returns to results. The generic create error is today's string. AT1 has a PR 1 variant.
  - R29 defines "shared" as chosen by at least min(2, N) people. This is a technical reading that keeps pair behaviour.
  - New ATs: AT58a, AT68 and AT69.
- 2026-11-24 planner amends D14 (an optional date now exists), R5/R6 (a Which day? answer is required with a time window and refused without one), R8 (the summary line shows a stored day), R37 (Swipe again pre-fills Which day?), *Fixed lists* (a fifth step, `SETUP_STEPS`) and R42 (the day is deleted with the session); its out-of-scope 'splitting the time into blocks' is now the planner spec. R9 stays true.
- 2026-11-28 group-profiles: the setup also runs in a solo-only mode (no Who step, 4 steps) on Friends & groups; `createSession` accepts up to 5 unnamed interest sets with group size 1.
