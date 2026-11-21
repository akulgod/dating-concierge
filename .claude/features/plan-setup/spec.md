# Plan setup: occasion, group size, time window (and sessions for 1 to N people)

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: plan-setup
Build order: 1 of 10 (GitHub issue #13; feeds #3 planner and #8 group step)
Depends on: core-loop, preferences, live-match, async-swipe, design-system (shipped); real-places and llm-call-log (built). Touches the same landing screen as area-autocomplete (open PR #12, branch `claude/serene-brahmagupta-s4w231`), so one of the two must be rebased on the other.

## Summary
Before a session exists, the creator taps through three playful question screens, one tap each: **What's the occasion?**, **Who's coming?** and **When?** (a predefined block such as "Night out, 7 PM to 1 AM", their own start and end, or "Not sure yet"), then the existing **Where?** screen. The answers are stored with the session and shown to its participants as one summary line; in this slice they don't change the cards. The group-size answer is real (user decision D1): a session holds exactly the chosen number of people, **1 to 6** (Assumption A2), instead of always 2.

**This is two features in one spec.** (a) The setup questions are small and low-risk. (b) Lifting the 2-person limit changes the security boundary (`resolveView`), matching, live match, the swap round, the places pool and three privacy principles. This spec covers both because the user asked for the limit to go now. It recommends building them as two slices, setup questions first (Q15).

**This changes CLAUDE.md principles 2, 3 and 4** and the *Roles* section (wording in *Proposed copy*), and supersedes parts of core-loop, async-swipe, live-match and real-places for sessions with 1 or 3+ people (*Changes to earlier specs*). Sessions of exactly 2 people, old and new, behave exactly as today.

## Problem & users
- **Creator:** wants to plan something specific, such as a birthday night out with 4 friends, a date or a solo afternoon. Today every session is "two people, any time", so a group of 4 can't use it at all, and someone alone has to fake a second person.
- **Guest:** one of up to 5 people (Assumption A2) who join through the link, with no account. Each wants the same as today: say no without pressure, and see only what the group agrees on.
- **Visitor:** anyone else with the link. They still see only join, full, expired or not-found, and learn nothing about the occasion, time, area or group.

What goes wrong today: a plan starts with a single "Where?" field and a fixed pair. The app doesn't know what the plan is for or when it happens, which the planner (#3) and group step (#8) need, and groups other than pairs are impossible.

## Scope
**In scope**
- Three question screens before the existing Where? screen, with fixed v1 lists (*Fixed lists*).
- Storing occasion, group size and time window with the session, and showing a one-line summary to participants.
- Sessions of 1 to 6 people: joining, full, waiting, nudges, matching, near-misses, live match, the curated swap round and the places pool generalised to N people.
- Solo sessions (N = 1): no link sharing, results are the person's own likes.
- Keeping every 2-person session (pre-deploy and new) behaving and reading exactly as today.
- CLAUDE.md principle, role and architecture updates, and history lines in earlier specs.

**Out of scope** (this feature)
- Using occasion or time to choose, filter or rank cards (the planner, #3), opening hours, splitting the time into blocks.
- A calendar date or day of the week; time zones.
- Inviting by anything other than the link; saved friend or group profiles (#8); accounts (#7).
- Changing the group size, leaving, or removing someone after create.
- Showing results before everyone has finished, or "go with who's here" (Q3 option b, *Later*).
- Showing like counts, vote tallies or rankings by number of likes.
- Groups above the upper bound (Q1).
- Sending occasion, group size or time window to OpenAI, Google or analytics.

**Later**
- Planner (#3) reads occasion and time window.
- "Go with who's here": the creator closes the group early (Q3).
- Pre-selecting the group size from the occasion (e.g. Date → 2).
- Larger "party" groups, if the upper bound proves too low.
- Creator can remove a person or reset a spot (needs some identity, #7).
- Retiring 2-person-only code paths once no pre-deploy session is alive (7 days after deploy).

## User stories
- As a creator, I want to tap "Birthday", "A group of 5" and "Night out" in three taps, so that the plan feels like a game, not a form.
- As a creator planning alone, I want to swipe on my own without sharing a link, and see what I liked.
- As a creator of a double date, I want exactly 4 people to be able to join, and nobody else.
- As a guest in a group, I want to say no to an idea without anyone learning it was me.
- As anyone in a group, I want to see only the ideas everybody liked.

## Decisions
- **D1 (user, 2026-11-21):** the group-size answer is real. Lift the 2-person limit now: a session allows the chosen number of people, including solo = 1. Legacy 2-person sessions must keep working. Principles 2 to 4 must be amended explicitly.

## Terms
- **N:** the session's group size, fixed at create. Pre-deploy sessions have N = 2.
- **Solo** = N 1; **pair** = N 2; **group** = N 3 to 6.
- **Participant:** the creator or a guest of the session. **Everyone** = all N participants.
- **Group full:** N participants have joined.

## Requirements

### A. Setup questions
- **R1** Tapping Start on the landing page opens the setup: four screens in this fixed order: Occasion, Who's coming, When, Where (**Assumption A1**). Where is today's area screen with today's rules (real-places R1 to R4). The session is created only when Where is confirmed; nothing is sent to the server before then.
- **R2** Each question screen shows one question, a step indicator ("1 of 4" to "4 of 4"), and large tappable tiles with an emoji and a short label (*Fixed lists*, *Proposed copy*). Tapping a tile moves to the next screen at once, with no Next button, except where R4 and R5 need a confirm. A Back control on screens 2 to 4 returns to the previous screen with the earlier answer shown as selected. Tiles work by touch, mouse and keyboard, and screen readers announce the question and each tile's label.
- **R3** **Occasion:** exactly one of the v1 occasions (*Fixed lists*). No free text.
- **R4** **Who's coming:** exactly one of: Just me (1), The two of us (2), Double date (4), or A group, which shows a − / + control from 3 to 6 (starting at 3) and a confirm button. The group size is a whole number from 1 to 6. Any combination of occasion and group size is allowed (**Assumption A3**).
- **R5** **When:** exactly one of the predefined blocks (*Fixed lists*), **Not sure yet** (no time window), or **Pick my own**, which shows a start and an end time in 30-minute steps and a confirm button. For Pick my own:
  - an end earlier than the start means the next day ("9 PM to 2 AM" is 5 hours);
  - the window must be at least 1 hour and at most 12 hours; equal start and end, or anything outside 1 to 12 hours, shows the inline error in *Proposed copy* and doesn't move on;
  - times are local wall-clock times with no date and no time zone, shown exactly as chosen (**Assumption A4**).
- **R6** The server validates all three answers when it creates the session, against the same fixed lists and rules. If any is missing or invalid, no session is created, no Google or OpenAI call is made, and the creator sees the generic create error (*Proposed copy*) on the Where screen with their answers kept. Answers are kept while moving Back and forward within the setup, and are lost on a page reload (**Assumption A5**).
- **R7** The answers must never appear in any URL (path, query or fragment), page title, metadata, share or nudge message, server log or analytics event. Moving between setup screens must not create separate analytics page views that reveal an answer.
- **R8** Occasion, group size and time window are stored with the session and can't be changed after create. They're shown only to the session's participants, as one summary line on the start, picks, waiting-for-picks, waiting-for-pool, done and results screens (*Proposed copy*, **Assumption A6**). They never appear on the join, full, expired or not-found screens.
- **R9** In this slice, occasion and time window don't change which cards anyone gets, the deck size, the pool, the searches or the ranking, and aren't sent to OpenAI, Google or any other third party. Group size changes only who can join and how waiting, matching and results work (sections B to F).

### B. Group size and joining
- **R10** A session holds at most N participants: the creator plus up to N − 1 guests. While fewer than N have joined, a visitor opening the link sees the join screen; once the group is full, a visitor sees "This session is full". A solo session is full from the moment it's created.
- **R11** Joining is first come, first served: the first N − 1 different browsers to tap Join become guests. Concurrent joins must never produce more than N participants; a browser that loses the race sees the full screen. A browser that is already a participant and taps Join again (for example from an old tab) keeps its one spot and is taken to its current screen.
- **R12** The join screen is the same for every session as today: it shows nothing about the occasion, time window, area, group size, how many have joined, or anything about anyone (**Assumption A7**).
- **R13** While the group isn't full, participants (never visitors) see how many have joined out of N on the start and done screens and the waiting-for-picks screen (*Proposed copy*, **Assumption A8**). No screen shows how many people have picked, swiped or finished, or which ones.
- **R14** Nobody can leave a session or be removed from it, and N can't change. A group that never fills, or where someone never finishes, gets no results; it expires after 7 days like any session (**Assumption A9**, Q3).
- **R15** **Solo:** the creator goes from Where straight to the picks screen. A solo session shows no start screen, share link, nudge or join screen to its creator, has no round 2 and no live match, and its results show as soon as the creator finishes swiping (R21).
- **R16** **Start and done screens for N ≥ 2:** the start screen (async-swipe R1) shows on reopen before picking while the group isn't full. The done screen and the waiting-for-picks screen show the share link (Copy link, Share) while the group isn't full, and the status line and nudge once it is (*Proposed copy*). For N = 2 this is exactly today's behaviour.

### C. Matching and results
- **R17** A **match** is a card that every participant liked (**Assumption A10**, Q2). For N = 2 this is today's rule.
- **R18** Results unlock only when the group is full and every participant has finished (round 1 with a match, or round 2, or the shared deck or pool). Until then nothing anyone sees depends on anyone else's swipes, except the live match in R26.
- **R19** **Near-misses (N ≥ 2):** when there are no matches, near-misses are the cards liked by the largest number of participants, among cards liked by at least one (**Assumption A11**, Q4). They're shown with no counts and no names, with "Swipe again". For N = 2 this is exactly today's "exactly one liked". If nobody liked anything, results say so and show only "Swipe again".
- **R20** Results never show how many people liked a card, who liked it, who passed, or which deck or round it came from. Everyone sees the same lists in the same order (deck or pool order, then as async-swipe A1).
- **R21** **Solo results** list the cards the creator liked, in deck or pool order, under a solo heading (*Proposed copy*, **Assumption A12**, Q9). With no likes they say so and offer "Swipe again". No near-misses.
- **R22** The results nudge (async-swipe R17) shows only to the participant who finished last among everyone, judged by finish times only, with the group button label for N ≥ 3 and today's message (*Proposed copy*). Solo has no nudge.

### D. Curated sessions (no built pool): rounds
- **R23** Round 1 is unchanged: each participant swipes their own 5-card deck. The system decides between results and round 2 only once everyone has finished round 1. A round-1 match is a card in every participant's deck that everyone liked.
- **R24** **Round 2 (N ≥ 3)** (**Assumption A13**, Q8): if there's no round-1 match, each participant's round-2 cards are every card in any other participant's deck that they haven't swiped, ordered by those participants' join order and then deck order, with duplicates once. Finishing, empty round 2 and the round-2 screen line follow async-swipe R9 and R10. Matches and near-misses are computed over the union of all decks. For N = 2 round 2 is exactly today's.
- **R25** The done screen in any round, for N ≥ 3, shows "Not everyone has finished yet." and never says who, how many, or which round anyone is in (async-swipe R14, R15 generalised).

### E. Live match
- **R26** In a pair or group, the "It's a match!" pop-up fires when a participant's saved like makes a card liked by everyone, that is, when every other participant's like on that card was saved strictly before the caller's (**Assumption A14**, Q5). Only the last liker sees it; everyone else sees nothing live. For N = 2 this is today's rule. In a group the pop-up uses the group footnote (*Proposed copy*). Solo has no live match.
- **R27** The reply to a pass, and to a like that doesn't complete "everyone liked it", must be identical whatever anyone else did with that card (live-match R4). The check reads only the other participants' saved answers for that one card, only for a like, only in the `swipe` view and only for a card in the caller's current round.

### F. Places sessions (resolved area)
- **R28** The pool is decided exactly once, starting when every participant's picks are stored, which requires the group to be full. In a solo session it starts when the creator's picks are stored. The 10-second and 20-second rules of real-places R24 count from the last participant's picks being stored.
- **R29** At most 3 place searches per pool, for every N (**Assumption A15**, Q7). They're chosen in this order until 3 are chosen: the kind shared by the most people's chips (ties in a random order fixed per session); each person's stored query, one search each, in a random order fixed per session; the other kinds by how many people chose them; the remaining kinds, rotating across people. Identical searches are made once.
- **R30** The ranking call (real-places R19) sends each person's chip names and stored raw free text labelled only "person 1" to "person N", in a random order fixed per session, and nothing else new. It's still one call per pool.
- **R31** **Fairness:** if a person has at least k eligible candidates serving them, they must be served by at least k of the 8 cards, where k = 3 for N = 2, 2 for N = 3 or 4, and 1 for N = 5 or 6 (k = min(3, ⌊8 / N⌋)). Solo has no fairness rule. A card can serve several people.
- **R32** The pool has exactly 8 cards for every N, with no round 2, as today.
- **R33** The places waiting screen (real-places R13) shows the share link while the group isn't full; once it is, it shows "Not everyone has picked yet." and the nudge for N ≥ 3, and today's copy for N = 2. Solo goes from picks straight to the pool waiting screen and then to card 1.
- **R34** Each participant's raw free text and query are stored and erased exactly as real-places R10 and R11 say, for each of the N participants. In a group that waits for a late picker, the earlier pickers' texts are stored until the pool is decided or the cleanup after expiry (at most 7 days plus up to a day, unchanged).

### G. Existing sessions and pairs
- **R35** Sessions created before deploy are pairs with no setup answers. They behave exactly as today on every screen, with today's copy, and show no summary line.
- **R36** A new pair session behaves exactly as today except for the summary line (R8): the same screens, copy, rules, round 2, live match and pool.
- **R37** "Swipe again" (and "Start a new one" from results) creates a new session with the same occasion, group size and time window as the old one, the area as today (real-places R32, R48), and the person who tapped it as creator, without showing the setup screens (**Assumption A16**, Q12). From a pre-deploy session it creates a pair session with the occasion and time window unset, which shows no summary line. "Start a new one" from the expired, not-found and full screens opens the full setup.

### H. Privacy, cost and housekeeping
- **R38** The feature collects nothing typed, and no names, contact details, dates, location beyond today's area, or accounts. It adds no dependency, env var, hosted service, cookie or analytics event.
- **R39** Failures are logged only through fixed `logEvent` names; no log, error message or analytics event contains an answer, a group size together with a session, or anything about who joined.
- **R40** Cost limits per session: at most N free-text calls (one per participant, unchanged per person); for a places session, at most 1 area lookup at create, 3 place searches and 1 ranking call; details and photo fetches as real-places R40 per participant view (so up to N times a pair's per-session total). Spend stays capped only by the OpenAI budget and Google Cloud quotas.
- **R41** Visitors, participants of other sessions and anyone on an expired or unknown link still can't see any session data or trigger any Google or OpenAI call (real-places R35, core-loop R5).
- **R42** Occasion, group size and time window are deleted with the session (7-day expiry plus daily cleanup).
- **R43** The PR that builds this feature must update CLAUDE.md principles 2, 3 and 4 and *Roles* with the wording in *Proposed copy*, *Current status*, the architecture notes on roles, `unique(session_id, role)`, `resolveView`, `computeResults`, `rounds.ts`, `isLiveMatch` and the pool build, and add a dated history line to the core-loop (R4, R5, R12 to R14), async-swipe (R8 to R17), live-match (R1, R3, R4, R6) and real-places (R13, R15, R17, R19, R21, R24) specs naming what this spec changes for sessions with N other than 2.

## Changes to earlier specs (for N ≠ 2 only; N = 2 is unchanged)
| Earlier rule | Change |
|---|---|
| core-loop R4, R5 (one guest; exactly 2 participants) | up to N − 1 guests; full at N (R10, R11) |
| core-loop R12 to R14, async-swipe R11 (match = both liked; near-miss = exactly one) | everyone liked; near-misses = top like count (R17, R19) |
| async-swipe R8 to R10 (round 2 = the other's deck) | union of others' decks (R24) |
| async-swipe R13 to R17 (done screen, nudges, finished last) | group copy, joined count, last of N (R13, R16, R22, R25) |
| live-match R1, R3, R4, R6 ("the other person") | every other participant (R26, R27) |
| real-places R13, R15, R17, R19, R21, R24 | N people (R28 to R33) |

## Impact on existing code (non-binding notes for the senior-developer)
- **`resolveView`** (security boundary): `join` / `full` decided by joined count versus N instead of "guest exists"; "other finished" becomes "everyone finished"; share and done screens switch on group full. Solo needs its own path (no share, no join). Must stay a pure function with N and the participant list as inputs.
- **`computeResults`, `hasRound1Match`, `round2Cards`, `unionDecks`, `isLastFinisher`, `deriveSessionState`, `needsLikes`:** all take exactly two people today (creator/guest or A/B). They need N-person versions; the N = 2 output must equal today's (a property test is the natural check).
- **`isLiveMatch` / `handleSwipe`:** today read one other participant's swipe; they'd read N − 1 for one card.
- **Schema:** `participants.role in ('creator','guest')` with `unique(session_id, role)` is the current 2-person guard, and `insertGuest` relies on that constraint's name to detect a lost race. A capacity rule (one creator, at most N rows per session) must be enforced atomically in the database. Sessions gain group size (default 2 for existing rows), occasion and time window.
- **Pool build / ranking:** `rank.ts` prompt labels and the R17 search plan, and fairness in `pool.ts`, are pair-specific.
- **Copy:** done, nudge, waiting and pop-up copy are written for "them"; group copy is new, pair copy must stay byte-identical (existing copy tests).
- **Landing:** `create-form.tsx` and `createSession` change; area-autocomplete (PR #12) changes the same field.
- **Polling:** the waiting screens' 5-second poll is per participant; N pollers per session instead of 2.

## Cost and latency with N people
| Per session | Solo | Pair (today) | 4 | 6 |
|---|---|---|---|---|
| Per-person OpenAI calls (one at each submit, ≤ 3 s each, in that person's own request) | 1 | 2 | 4 | 6 |
| Google Text Search (places) | ≤ 3 | ≤ 3 | ≤ 3 | ≤ 3 |
| OpenAI ranking (places) | 1 | 1 | 1 | 1 |
| Place Details (≈ 8 cards + up to 8 result rows per person, more on reloads) | ≈ 16 | ≈ 32 | ≈ 64 | ≈ 96 |
| Waiting-screen polls (every 5 s per waiting person) | 0 | ≤ 2 | ≤ 4 | ≤ 6 |

Pool-build latency is about the same as a pair's (the ranking prompt grows by up to 4 × 200 characters of free text). The real delay in a group is waiting for the slowest person to join and pick, which this spec doesn't shorten (Q3). Place Details at about 6 × a Text Search (CLAUDE.md) makes details the main Google cost, and it grows linearly with N.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Occasion (one of a fixed list) | creator, setup | the session's participants (summary line) | deleted with the session |
| Group size N (1 to 6) | creator, setup | participants (summary line, "x of N here"); visitors infer only "not full" vs "full" | deleted with the session |
| Time window (start and end, or none) | creator, setup | participants (summary line) | deleted with the session |
| Joined count | derived | participants, while not full | not stored separately |
| Area, picks, free text, query, decks, swipes, pool | as today | as today; now up to 6 participants see the area | as today |
| Each person's free text in the ranking call | as today, × N | OpenAI (labelled person 1 to N) | OpenAI up to 30 days (principle 5 exception) |

## Privacy & safety review
1. **No personal data:** complies. Occasion and time window are picked from fixed lists or 30-minute steps, never typed, carry no date and no name. Together with the area, a time window says roughly where and when a group will be; it's shown only to participants, never sent to third parties or analytics, and deleted with the session (R7 to R9, R42). "Birthday" with no date and no name doesn't identify anyone. The free-text exceptions are unchanged per person, but now apply to up to 6 people per session (R34).
2. **Nobody sees the other person's individual swipes:** **must be amended** (wording in *Proposed copy*). Only cards everyone liked, plus unattributed near-misses without counts, are shown (R17, R19, R20). Known limitation: in a group, people who compare their own swipes outside the app can deduce more about the rest. For example, in a group of 3, if two people both liked a card that isn't a match, they know the third passed it. This already holds for a pair (you know the other's answer on every card you liked); groups widen it. Showing no counts limits it. A creator or friend taking several spots from different browsers can do the same alone (*Abuse*).
3. **Results only after both finish:** **must be amended** to "after everyone finishes" (R18). Exception (a), live match, now fires only for the last of N likers and tells them that everyone else liked the card (R26), which is the same fact results will show. Exception (b), the swap round, now tells everyone there was no unanimous match yet (R24).
4. **Links are unguessable and a session has exactly 2 people:** **must be amended** to "exactly the number of people chosen at create, 1 to 6" (R10, R11). Links stay unguessable (unchanged). A larger N means a forwarded link stays joinable for longer, by more strangers (*Abuse*).
5. **Short retention:** complies. New fields are deleted with the session (R42). The per-person free-text retention window is unchanged, but in a group the earlier pickers' texts may stay up to the 7-day expiry if someone never picks (R34), which is also true for a pair today.
6. **Server-only data access:** complies. Nothing new reaches the browser except the summary line and the joined count, rendered by the server for participants only.
7. **Analytics is cookieless and URL-masked:** complies if R7 holds: no answers in URLs; the setup screens must not be distinct URLs that reveal an answer (e.g. `/new?occasion=birthday` would leak it to analytics).

Abuse scenarios considered:
- **Stranger joins via a forwarded link:** with N up to 6, a link stays open until the group fills. A stranger who joins sees the area, occasion, time window and the group's results. Mitigation in this slice: links are unguessable, the join screen shows nothing (R12), and joined count shows participants whether everyone expected has joined (R13). No removal (R14); the creator can start a new session. Listed under *Later*.
- **Locating or stalking someone:** area plus time window plus "Date" tells participants roughly where and when. Only participants see it, never visitors, URLs, share messages or analytics (R7, R8, R12). No exact address (real-places R3), no date.
- **One person takes several spots** (several browsers) to force or block a unanimous result, or to deduce someone's swipes: possible without accounts; known limitation. Group full stops it once the group fills.
- **Pressure and retaliation in a group:** with unanimity, one person's pass blocks a match. The group learns only "no match" or the near-miss list, never who passed (R19, R20). Live match tells only the last liker that everyone else liked a card, never who passed anything else.
- **Catfishing / fake profiles:** not applicable: there are no profiles or names.
- **Sharing someone's data without consent:** participants could screenshot the summary line or results; the summary carries no personal data.
- **Solo session link shared:** anyone opening it sees "full"; nothing else (R10, R15).

## Known limitations
- A group that never fills or where one person never finishes never sees results (R14, Q3).
- Colluding participants can deduce more about others' swipes as N grows (principle 2 above).
- Up to N times a pair's Google details spend per session (R40).

## Acceptance tests
### Setup
- **AT1** (R1, R2, R3, R4, R5) Given the landing page, When the creator taps Start, "Birthday", "Double date", "Night out" and enters "Pune" on Where and confirms, Then a session is created with occasion Birthday, group size 4 and time 7 PM to 1 AM, and each tap moved to the next screen with no Next button.
- **AT2** (R2) Given the creator is on When, When they tap Back twice, Then Occasion shows with "Birthday" selected; tapping it again keeps the later answers until changed.
- **AT3** (R2) Given a keyboard-only user, When they tab through the Occasion screen and press Enter on a tile, Then it's chosen and focus moves to the next screen's question; a screen reader announces question and labels.
- **AT4** (R4) Given Who's coming, When the creator taps A group, Then a − / + control shows 3; − at 3 does nothing, + stops at 6; confirm stores the shown number.
- **AT5** (R5) Given Pick my own, When the creator chooses 9:00 PM to 2:00 AM, Then it's accepted as a 5-hour window across midnight.
- **AT6** (R5) Given Pick my own, When the creator chooses 7:00 PM to 7:30 PM (30 min), 7:00 PM to 7:00 PM, or 7:00 AM to 7:30 PM (12.5 h), Then each shows the inline time error and stays on When; 7:00 PM to 8:00 PM (1 h) and 7:00 AM to 7:00 PM (12 h) are accepted.
- **AT7** (R5) Given When, When the creator taps Not sure yet, Then the session is created with no time window and the summary line omits the time.
- **AT8** (R6) Given a forged create request with occasion "wedding", group size 0, 7 or 2.5, or a 13-hour window, When it reaches the server, Then no session is created, no Google or OpenAI call is made, and the generic error shows with answers kept.
- **AT9** (R6) Given the creator is on Where with answers chosen, When they reload the page, Then the setup starts again at Occasion with nothing selected.
- **AT10** (R7) Given production analytics, When a creator goes through all four screens and creates a session, Then no URL, title or analytics payload contains an occasion, group size or time; the URL never changes in a way that encodes an answer.
- **AT11** (R8, R12) Given a session with answers, When a participant opens the start, picks, waiting, done and results screens, Then each shows the summary line; When a visitor opens join, full, expired or not-found, Then none shows it, and page HTML and metadata contain none of the answers.
- **AT12** (R8) Given a created session, When any request tries to change occasion, group size or time, Then nothing changes.
- **AT13** (R9) Given two places sessions with identical picks, area and seeds but different occasions and time windows, When the pools are built, Then the OpenAI and Google requests are byte-identical and contain no occasion, size or time.

### Joining and group size
- **AT14** (R10, R11) Given a session with N = 4 and 2 joined, When a new browser taps Join, Then it becomes a participant; When a fifth browser opens the link after the 4th has joined, Then it sees "This session is full" and no session data.
- **AT15** (R11) Given N = 4 with 3 joined, When two browsers tap Join at the same moment, Then exactly one becomes a participant and the other sees full; the session has 4 participants.
- **AT16** (R11) Given a guest already in the session, When they tap Join again from an old tab, Then they keep one spot and land on their current screen; the joined count doesn't change.
- **AT17** (R10, R15) Given a solo session, When anyone other than the creator opens the link, Then they see full, including immediately after create.
- **AT18** (R12) Given N = 6 with 1 joined, When a visitor opens the link, Then the join screen is identical to a pair session's: no size, count, occasion, time or area.
- **AT19** (R13) Given N = 4 with 2 joined, When the creator opens the start screen or their done screen, Then it shows "2 of 4 here" and the share link; no screen anywhere shows how many have picked, swiped or finished.
- **AT20** (R14) Given N = 3 where one guest never joins, When the other two finish, Then both see the done screen with "2 of 3 here" and the share link until expiry; after 7 days everyone sees expired.
- **AT21** (R15) Given the creator chose Just me, When they confirm Where, Then they go straight to picks; after swiping their last card they see results at once; no share, nudge, round 2 or pop-up appears at any point.
- **AT22** (R16) Given N = 4 with all 4 joined and the caller finished, When they see the done screen, Then it shows "Not everyone has finished yet." and the nudge, no share link and no count.

### Matching and results
- **AT23** (R17, R20) Given N = 3 where A, B and C liked card X, and A and B liked Y, When everyone has finished, Then results list X only, with no counts or names, identical for all three.
- **AT24** (R18) Given N = 4 with 3 finished and the 4th mid-deck, When the 3 open the link, Then they see the done screen, and nothing on it depends on anyone's swipes.
- **AT25** (R19) Given N = 4 with no card liked by everyone, where Y and Z were liked by 3 and W by 2, When all finish, Then near-misses are Y and Z (not W), shown without counts, with Swipe again.
- **AT26** (R19, R36) Given any pair session (pre-deploy or new) and the same swipes as today's test fixtures, When results are computed, Then matches and near-misses equal today's output exactly.
- **AT27** (R19) Given N = 3 where nobody liked anything, When all finish, Then results say nothing was liked and offer only Swipe again.
- **AT28** (R21) Given a solo session where the creator liked 3 of 8, When they finish, Then results list those 3 in pool order under the solo heading; with 0 liked they show the solo empty copy and Swipe again.
- **AT29** (R22) Given N = 3 where C finished last, When each opens results, Then only C sees "Tell everyone the results are in", sharing "Our results are in:" and the link.

### Curated rounds
- **AT30** (R23) Given a curated N = 3 session where card X is in all three decks and all liked it, When all finish round 1, Then all see results, no round 2.
- **AT31** (R24) Given a curated N = 3 session with no round-1 match and decks A = {1,2,3,4,5}, B = {4,5,6,7,8}, C = {8,9,10,11,12}, When round 2 starts, Then A's round-2 cards are 6,7,8,9,10,11,12 (B's then C's order, 8 once), and matches and near-misses are computed over cards 1 to 12.
- **AT32** (R24) Given a curated N = 3 session where one participant's round 2 is empty, When round 2 starts, Then that participant is finished round 2 at once and sees the done screen.
- **AT33** (R24, R36) Given a curated pair session, When round 2 starts, Then each person's round-2 cards are exactly today's (the other's deck minus their own).
- **AT34** (R25) Given N = 3 in round 2 where the caller finished, When they see the done screen, Then it shows "Not everyone has finished yet." with no round, name or count.

### Live match
- **AT35** (R26) Given N = 3 where A liked X, then B liked X, When C likes X, Then only C sees the pop-up with the group footnote; A and B saw nothing live.
- **AT36** (R26) Given N = 3 where A liked X and C passed X, When B likes X, Then B gets the same reply as a like nobody else made.
- **AT37** (R27) Given N = 4, When the caller passes card X, Then the reply is byte-identical whether the others liked X, passed it, hadn't swiped it, or hadn't joined.
- **AT38** (R27) Given N = 3 where A and B saved likes on X, When C sends a forged "like" after already passing X, Then no pop-up shows and C's answer stays a pass.
- **AT39** (R26) Given a solo session, When the creator likes any card, Then no pop-up shows.

### Places
- **AT40** (R28) Given a places session with N = 4 where 3 have picked and the 4th hasn't joined, When anyone loads the page, Then no Google search or ranking call is made and the 3 see the places waiting screen with "3 of 4 here" and the share link.
- **AT41** (R28) Given a places solo session, When the creator submits picks, Then the pool is built and they reach card 1 of 8 without any share or nudge screen.
- **AT42** (R28) Given N = 4 where the 4th picker's picks are stored at time t and the build is cut off, When a participant loads at t + 21 s, Then the session falls back without calling Google or OpenAI again, and all four free texts and queries are erased.
- **AT43** (R29, R40) Given N = 6 where all 6 have stored queries, When the pool builds, Then at most 3 searches are made, each containing exactly one query or kind terms only, and no more than 1 ranking call.
- **AT44** (R30) Given N = 4, When the ranking call is made, Then it labels people "person 1" to "person 4" in a session-fixed random order and contains no query, area, place ID or participant identifier.
- **AT45** (R31) Given N = 4 where each person has at least 2 eligible candidates serving them, When the pool is decided, Then each person is served by at least 2 of the 8; for N = 5 each by at least 1; for N = 2 each by at least 3 (unchanged).
- **AT46** (R33) Given N = 3 with all joined and the caller has picked, When they see the places waiting screen, Then it shows "Not everyone has picked yet." and the nudge.
- **AT47** (R34) Given N = 3 where 2 have picked with free text and the 3rd never picks, When the session expires and the daily cleanup runs, Then both stored texts and queries are erased.

### Existing sessions, Swipe again
- **AT48** (R35) Given a session created before deploy, When either participant or a visitor opens it at any stage, Then every screen and its copy are identical to today's, with no summary line and no error.
- **AT49** (R36) Given a new pair session, When both go through picks, swipes, live match, round 2 and results, Then every screen's copy equals today's, except the added summary line.
- **AT50** (R37) Given results of an N = 4 Birthday, Night out session in Pune, When a guest taps Swipe again, Then a new N = 4 Birthday, Night out session in Pune is created with that guest as creator and no setup screens shown.
- **AT51** (R37) Given results of a pre-deploy session, When someone taps Swipe again, Then a pair session with no occasion or time is created and shows no summary line.
- **AT52** (R37) Given the expired screen, When someone taps Start a new one, Then the setup starts at Occasion.

### Privacy, cost, access
- **AT53** (R38) Given the build PR, When its diff is reviewed, Then it adds no dependency, env var, hosted service, cookie or analytics event, and no text input in the setup.
- **AT54** (R39) Given any create, join or pool failure, When server logs are inspected, Then they contain only fixed `logEvent` names and no answers, sizes linked to a session, or join details.
- **AT55** (R40) Given an N = 6 places session run end to end with no reloads, When requests are counted, Then there are 6 free-text calls, 1 area lookup, ≤ 3 searches, 1 ranking call, and details fetches within real-places R40 per participant.
- **AT56** (R41) Given a participant of another session or a visitor on a full N = 4 session, When they request the card or photo routes or post a swipe, Then they get not-found or the visitor reply and no Google or OpenAI call is made.
- **AT57** (R42) Given a session expired for over a day, When the daily cleanup runs, Then its occasion, group size and time window are gone with it.
- **AT58** (R43) Given the build PR, When CLAUDE.md and the core-loop, async-swipe, live-match and real-places specs are read, Then principles 2 to 4 and *Roles* match *Proposed copy* and each spec has a dated history line naming the changed requirements.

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
| R10 | AT14, AT17 |
| R11 | AT14, AT15, AT16 |
| R12 | AT11, AT18 |
| R13 | AT19 |
| R14 | AT20 |
| R15 | AT17, AT21 |
| R16 | AT22 |
| R17 | AT23 |
| R18 | AT24 |
| R19 | AT25, AT26, AT27 |
| R20 | AT23 |
| R21 | AT28 |
| R22 | AT29 |
| R23 | AT30 |
| R24 | AT31, AT32, AT33 |
| R25 | AT34 |
| R26 | AT35, AT36, AT39 |
| R27 | AT37, AT38 |
| R28 | AT40, AT41, AT42 |
| R29 | AT43 |
| R30 | AT44 |
| R31 | AT45 |
| R32 | AT41 |
| R33 | AT46 |
| R34 | AT42, AT47 |
| R35 | AT48 |
| R36 | AT26, AT33, AT49 |
| R37 | AT50, AT51, AT52 |
| R38 | AT53 |
| R39 | AT54 |
| R40 | AT43, AT55 |
| R41 | AT56 |
| R42 | AT57 |
| R43 | AT58 |

## Fixed lists (v1, proposed; the issue leaves the final lists open, Q14)
- **Occasions:** 💘 Date · 🍻 Night out with friends · 🎂 Birthday · 🧭 Solo adventure · 🏡 Family time · 🛋️ Just hanging out.
- **Who's coming:** 🙋 Just me (1) · 👯 The two of us (2) · 💑💑 Double date (4) · 🎉 A group (3 to 6).
- **When (predefined blocks):** 🥞 Brunch o'clock, 11 AM to 2 PM · ☀️ Lazy afternoon, 2 PM to 6 PM · 🍝 Dinner and a bit, 7 PM to 10 PM · 🌙 Night out, 7 PM to 1 AM · 🦉 What's a curfew?, 9 PM to 3 AM · 🤷 Not sure yet · ✏️ Pick my own.

## Proposed copy
- Occasion screen: "What's the occasion?"
- Who's coming screen: "Who's coming?"; group confirm button "That's us".
- When screen: "When are we doing this?"; Pick my own labels "From" / "Until"; confirm "Lock it in".
- Time error: "Pick between 1 and 12 hours."
- Create error (generic): "Something went wrong. Try again."
- Summary line: "🎂 Birthday · 4 people · 7 PM – 1 AM"; solo "🧭 Solo adventure · Just you · 2 PM – 6 PM"; no time: "🍻 Night out with friends · 2 people".
- Joined count: "2 of 4 here".
- Group done screen: "Not everyone has finished yet."
- Group places waiting: "Not everyone has picked yet."
- Group nudges: done "I'm done, your turn:"; picked "I've picked, your turn:"; results "Our results are in:" (unchanged messages; they already work for groups). Group results button: "Tell everyone the results are in" (pairs keep "Tell them the results are in").
- Group live-match footnote: "Everyone liked this one."
- Solo results heading: "Your picks"; solo empty: "Nothing grabbed you this time."
- **CLAUDE.md principle 2 (proposed):** "**Nobody sees anyone else's individual swipes.** Only cards everyone in the session liked (matches) are shown, plus unattributed near-misses, with no counts, when there's no match. That's what lets people say "no" without pressure. In a solo session the person sees their own likes."
- **CLAUDE.md principle 3 (proposed):** "**Results only after everyone finishes.** Two exceptions: (a) when your like makes a card liked by everyone, you're told it's a match for that card at that moment (live-match spec); (b) if everyone finishes their own deck with no match, each then swipes the cards from everyone else's decks they haven't seen, which tells everyone there was no match yet (async-swipe and plan-setup specs). Nothing else is shown before everyone finishes, and earlier likers see nothing until results."
- **CLAUDE.md principle 4 (proposed):** "**Links are unguessable and a session has exactly the number of people chosen at create (1 to 6).** Nobody else can join once it's full."
- **CLAUDE.md Roles (proposed):** "Creator: starts a session and answers the setup questions. Guest: one of up to N − 1 people who join via the link. Visitor: anyone else with a link; they see only join, full, expired or not-found screens."

## Assumptions
- **A1:** The three questions come before the existing Where screen, which stays last and unchanged.
- **A2:** Upper bound on group size is 6.
- **A3:** Any occasion can go with any group size; no pre-selection.
- **A4:** Times are wall-clock only, 30-minute steps, 1 to 12 hours, across midnight allowed, no date or time zone.
- **A5:** Setup answers live in the browser until create and are lost on reload.
- **A6:** The answers are stored and shown to participants as a summary line, though nothing uses them yet.
- **A7:** The join screen shows nothing about the session, as today.
- **A8:** Participants see the joined count ("x of N here") while the group isn't full; never finished or picked counts.
- **A9:** Results wait for all N to join and finish; no early close.
- **A10:** A match in a group means everyone liked it.
- **A11:** Group near-misses are the cards with the highest like count below everyone, shown without counts.
- **A12:** Solo results list the person's own likes.
- **A13:** Curated group round 2 is every unseen card from everyone else's decks.
- **A14:** Group live match fires only for the like that completes "everyone liked it".
- **A15:** Places searches stay capped at 3 for every N; fairness is min(3, ⌊8 / N⌋) cards per person.
- **A16:** Swipe again copies occasion, group size and time window and skips the setup.

## Open questions
Ordered by importance; ask one at a time.

1. **What is the upper bound on group size?** (A2) It sets cost (Place Details grows about linearly with N), how long a group waits for its slowest member, and how far a forwarded link spreads.
   - (a) **6** (recommended): covers solo, date, double date and a small birthday group; about 3 × a pair's details spend.
   - (b) 4: covers double dates only; the smallest change.
   - (c) 8: bigger parties; unanimous matches get rare and waits get long.
   - (d) 10.
2. **What counts as a match in a group?** (A10)
   - (a) **Everyone liked it** (recommended): keeps "say no without pressure" and the simplest principle 2 wording; matches get rarer as groups grow.
   - (b) A majority liked it (more than half): more matches, but anyone who liked a card that's a majority match learns most others liked it too.
   - (c) Show every liked card ranked by how many liked it, with counts: most useful for big groups, but counts reveal much more about individual votes, especially in groups of 3.
3. **When do results unlock if someone never joins or never finishes?** (A9)
   - (a) **Wait for all N** (recommended for this slice): simplest and matches principle 3; a no-show blocks the group until expiry.
   - (b) The creator can tap "Go with who's here" once at least 2 have joined and all who joined have finished; this closes the group to new joiners and computes results over them. Adds a creator power and a new screen.
   - (c) Results unlock automatically 24 hours after the first finisher, over whoever finished.
4. **What are near-misses in a group?** (A11)
   - (a) **Cards with the highest like count short of everyone, no counts shown** (recommended): equals today's rule for pairs.
   - (b) Every card at least one person liked, no counts: more options, less signal.
   - (c) No near-misses for groups; only Swipe again.
5. **How does live match work in a group?** (A14)
   - (a) **Pop-up only for the like that makes it unanimous** (recommended): same rule as today for pairs; the last liker learns everyone else liked it.
   - (b) No live match in groups of 3 or more: reveals nothing early, loses the fun moment.
6. **What do participants see about who has joined?** (A8)
   - (a) **"x of N here" while not full, nothing about picking or finishing** (recommended).
   - (b) Nothing at all: most private, but the creator can't tell whether everyone made it in, or whether a stranger took a spot.
   - (c) Joined count plus "x of N finished": helps nudge, but tells everyone who's slow.
7. **How should the places search plan and fairness scale?** (A15)
   - (a) **Keep at most 3 searches; fairness min(3, ⌊8/N⌋) cards per person** (recommended): Google search cost flat; in groups of 4+ not every query gets its own search (their text still reaches the ranking).
   - (b) Up to 4 searches for groups of 3+: slightly more variety, one more search per group.
   - (c) One search per person's query plus one chip search (up to 7 for 6 people): every text reflected, highest cost.
8. **How should curated (fallback) sessions work for groups?** (A13)
   - (a) **Round 2 = every unseen card from everyone else's decks** (recommended): generalises today's rule; with a ~25-card catalogue, round 2 is at most about 20 cards.
   - (b) For groups, no per-person decks: wait until everyone has picked, then everyone swipes one shared curated deck of 8, no round 2 (like the places pool). Simpler results, but nobody swipes until the last person picks.
9. **What do solo results show?** (A12)
   - (a) **The cards you liked, in deck order** (recommended).
   - (b) The cards you liked plus "pick one for us" (a random pick among them): more fun, extra scope (already a later candidate).
10. **Should occasion and time window be stored and shown now, though nothing uses them until the planner (#3)?** (A6)
   - (a) **Store and show a summary line to participants** (recommended): the answers feel real, and #3 and #8 can use them.
   - (b) Store but don't show until the planner.
   - (c) Ask only Who's coming now; add occasion and time with the planner spec (smallest slice; departs from the issue).
11. **Should the join screen hint at the occasion?** (A7)
   - (a) **Show nothing, as today** (recommended): a forwarded link reveals nothing.
   - (b) Show the occasion only ("You're invited to a 🎂 Birthday"): more inviting; reveals the occasion to anyone with the link.
12. **What should Swipe again keep?** (A16)
   - (a) **Same occasion, group size, time and area, no setup screens** (recommended).
   - (b) Same area and group size, ask occasion and time again.
   - (c) Show the full setup again, pre-filled.
13. **Time window rules?** (A4, A5)
   - (a) **30-minute steps, 1 to 12 hours, across midnight allowed, no date; answers lost on reload** (recommended).
   - (b) 15-minute steps, 30 minutes to 16 hours.
   - (c) Predefined blocks and Not sure yet only, no Pick my own: simplest; less flexible than the issue asks.
14. **Are the v1 lists in *Fixed lists* (occasions, group tiles, time blocks and their names) OK?** (A3)
   - (a) **Use them as proposed for now; final lists later** (recommended).
   - (b) The user supplies the lists before build.
   - (c) Use them, and also pre-select a group size from the occasion (Date → 2, Solo adventure → 1).
15. **How should this be built and shipped?**
   - (a) **One spec, two build slices and PRs: setup questions first (all sessions stay pairs, Just me and groups hidden), then N-person sessions** (recommended): the low-risk part ships quickly and the security-boundary change gets its own review.
   - (b) One PR for everything.
   - (c) Split into two specs (`plan-setup`, `group-sessions`) and approve them separately.

## History
- 2026-11-21 draft written (issue #13; user decision D1 to lift the 2-person limit now).
