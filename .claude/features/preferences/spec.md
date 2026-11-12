# Preferences: pick what you're into, swipe 5 cards

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: preferences
Build order: #2 (new; first feature after milestone 1 core-loop)
Depends on: core-loop (shipped). Reuses its session, participant, swipe, waiting, results and expiry behaviour.

## Summary
Today both people swipe all 25 activities, which is too long. With this feature, each person first taps at least 3 category chips (and can optionally type what they're in the mood for). Once both have done that, the system builds **one shared 5-card deck** from both people's picks, and both swipe it. Matching, near-misses, results and "Swipe again" work as before on the smaller deck. This milestone filters only the existing 25-activity catalogue. No real places, location, live APIs or generated cards.

## Problem & users
Swiping 25 cards takes too long for a "what shall we do tonight?" decision, and many of the cards are things one person would never pick. People want a short deck that already fits what they're both into.

Roles (from CLAUDE.md):
- **Creator:** starts the session, picks their chips, shares the link.
- **Guest:** joins via the link, picks their chips.
- **Visitor:** anyone else with the link. They still see only the join, full, expired or not-found screens, and cannot submit picks.

## Scope
**In scope**
- A "picks" screen for each participant before swiping: 6 category chips (at least 3 required) and an optional free-text box.
- Free-text keyword matching against activity titles, used only to steer deck selection. The text itself is never stored.
- A waiting screen for whoever submits picks first.
- One shared deck of 5 activities, built from both people's picks once both have submitted, with fixed fairness rules.
- Existing in-flight sessions (created before this ships) keep working with their 25-card deck.

**Out of scope** (this feature)
- Real places, location, maps, live APIs, events, showtimes.
- Generating new cards from preferences (e.g. "likes bowling" → nearby bowling alleys).
- Per-person decks.
- Editing picks after submitting them.
- Remembering picks across sessions (there are no accounts).
- Interpreting free text with an AI model or any third-party service.
- Finer-grained tags than the 6 existing categories (see Open question 4).
- Changes to the activity catalogue itself.

**Later**
- Generated or location-based cards from preferences: needs location, live APIs and a separate privacy review.
- "Swipe again" with the same partner, building a fresh deck that excludes cards already seen.
- Finer chips (sub-tags such as "games", "music", "food out", "cook at home") if 6 categories prove too coarse.
- A "pick one for us" step on the results screen.

## User stories
- As a creator, I want to say what I'm into in a few taps before sharing, so that the cards fit me.
- As a guest, I want to tap a few chips after joining and get straight to a short deck, so that it still feels like a game, not a form.
- As either person, I want to swipe only about 5 cards, so that we decide in under a minute.
- As either person, I want my picks and anything I type to stay private, so that I can be honest without the other person seeing it.

## Requirements

### Picks screen
- **R1** Before swiping in a new session, each participant must see a picks screen. The creator reaches it from the share screen. Its button replaces "Start swiping" (**Assumption A1**). The guest reaches it straight after tapping "Join".
- **R2** The picks screen shows exactly 6 chips, one per catalogue category, with the labels in *Proposed copy*. Tapping a chip toggles it on and off. Chips can also be toggled with the keyboard, and each one exposes its selected state to screen readers.
- **R3** A participant cannot continue until at least 3 chips are selected. The Continue button stays disabled below 3, and a hint shows how many more are needed. Selecting up to all 6 is allowed. The server must reject a submission with fewer than 3 chips, more than 6, duplicates, or any value outside the 6 categories.
- **R4** The picks screen has one optional free-text box labelled as optional, with a limit of 200 characters after trimming. The input stops accepting text at 200 characters. The server rejects a submission over 200 characters. An empty or whitespace-only box counts as no text.
- **R5** A participant submits picks once. After a successful submission they cannot change them. A repeated or concurrent second submission from the same participant has no effect: the first one wins.
- **R6** Only a participant of a live session who hasn't submitted yet can submit picks for that session. Visitors, participants of other sessions, and anyone using an expired or unknown link cannot. They get the screen that link would normally show, and nothing is stored.

### Free text
- **R7** At submission, the system turns the free text into a set of matched activities. An activity matches when a word in the text equals a word in the activity's title. Matching ignores case and a single trailing "s", uses whole words only, and skips words shorter than 4 letters and words on a fixed stop-list (**Assumption A2**). Matched activities count as that person's interests in R12, whatever chips they chose.
- **R8** The raw free text must never be stored in the database or written to server logs, error messages or analytics. It must not be shown again after submission, to anyone, including its author. Only the matched activities from R7 are kept.

### Waiting for picks
- **R9** A participant who has submitted picks while the other hasn't sees a "waiting for picks" screen. If the guest hasn't joined, the screen shows the share link (as the core-loop waiting screen does). If the guest has joined, it says the other person is still picking. It must move to the first card within 5 seconds of the deck being built, without a manual refresh.
- **R10** No participant can see or swipe any card until the deck has been built. The server must reject swipes for a session with no deck yet.

### The shared deck
- **R11** The system must build one deck per session, only after both participants have submitted picks. Both participants see the same cards in the same order. Once built, the deck never changes, even if the catalogue changes later (as core-loop R7).
- **R12** The deck has exactly 5 activities, or every active activity if fewer than 5 are active. Only active activities are eligible. A person is *interested* in an activity if its category is one of their chips or it matched their free text (R7). Cards are chosen in this order until 5 are picked:
  1. **Both interested.** Activities matched by either person's free text go first, then the rest. Within each group, cards are taken one category at a time in rotation, so no category takes a second card before every other category in the group has had one.
  2. **Exactly one interested.** Cards alternate between creator-only and guest-only activities, so the two counts differ by at most 1 unless one side runs out. Within each side, free-text matches go first, then category rotation as in step 1.
  3. **Neither interested.** These fill any remaining slots, in category rotation.

  Ties within a category are broken by a random order fixed per session (R13).
- **R13** The final deck order is shuffled, so a card's position doesn't show why it was chosen. The shuffle and tie-breaks are random, but they're fixed once per session: building the same session's deck twice gives the same deck. Two sessions with identical picks can get different decks.
- **R14** If both participants submit at the same moment, exactly one deck must be built and both must see it. If building fails after both have submitted, the next page load or poll from either participant must build it, so nobody is stuck waiting while both have submitted.

### Unchanged flow on the new deck
- **R15** Swiping, finishing, waiting, results, matches, near-misses and "Swipe again" behave as in core-loop R8–R15, applied to the 5-card deck. The progress counter shows "n of 5". "Swipe again" still creates a new session with a new link, and both people make their picks again.
- **R16** Results never include anyone's chips, free text or matched activities, and never say why a card was in the deck.

### Privacy, expiry, existing sessions
- **R17** Neither participant can see the other's chips, free-text matches, or whether a card came from their own picks or the other person's, at any point. The only thing either person learns about the other's picks is the shared deck itself.
- **R18** If the second participant never submits picks (or the guest never joins), the session expires 7 days after creation, like any other (core-loop R16), and shows the expired screen. Picks are deleted along with the session.
- **R19** Sessions created before this feature shipped, which already have a full deck, must keep working with that deck and the original flow, with no picks screen.
- **R20** The feature must collect no new personal data. Chips are category choices. The raw free text is discarded at submission (R8).

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Chips selected (3–6 of the 6 categories) | Participant, on the picks screen | Server only. Never shown to the other person, and not shown back to the author after submission | Deleted with the session (7-day expiry + daily cleanup, so at most ~8 days) |
| Free text (≤200 chars, may contain anything, including personal data) | Participant, optional | Only the author, while typing. The server processes it in memory during submission | **Never stored or logged.** Discarded when the submission request ends |
| Matched activities from free text | Derived at submission | Server only | Deleted with the session |
| "Has submitted picks" (yes/no) | Derived | Server; it shapes the other person's waiting screen ("still picking") | Deleted with the session |
| Shared 5-card deck | Built by the system from both people's picks | Both participants | Deleted with the session |
| Session, participants, swipes | As core-loop | As core-loop | As core-loop |

## Privacy & safety review
1. **No personal data:** Chips are category choices, not personal data. The free-text box is where someone could type a name, phone number, address or something sensitive ("my ex hates bowling"). R8 keeps it out of the database, logs and screens, and only matched activities are stored. Because it never sends text to any third party, the feature also adds no data processor. Proposed copy tells people the text is only used to pick cards. Complies.
2. **Nobody sees the other person's individual swipes:** Swipes are unchanged, and only the overlap and unattributed near-misses are shown. The same rule now covers picks (R16, R17). **Residual inference:** The shared deck itself hints at the other person's picks. If I chose food, outdoors and chill and the deck contains a culture card, the other person probably chose culture (unless it's filler from step 3). R13's shuffle hides *why* a card is there, but not *that* it's there. This is the same kind of tradeoff as the near-miss deduction accepted in core-loop, and milder: it reveals interest in a category, not a yes or no on an activity. Flagged as Open question 5.
   - **Near-misses on 5 cards:** With 5 cards, the near-miss list is short, so it's easier to work out what the other person liked (anything on it you passed). The rule is unchanged, but each list carries more information per card. Covered by Open question 3.
3. **Results only after both finish:** Unchanged (R15). Also, no card is visible until both have submitted picks (R10).
4. **Unguessable links, exactly 2 people:** Unchanged. Visitors can't submit picks (R6), so a third person can't influence the deck.
5. **Short retention:** Picks are deleted with the session (R18). Free text is never retained (R8).
6. **Server-only data access:** Picks are stored server-side with RLS on, no policies and no grants for browser roles, like every other table. Deck selection runs on the server.

Abuse scenarios considered:
- **Hidden message to the other person through free text** (harassment, a phone number, an insult): the text is never shown to anyone (R8), so the box can't carry a message.
- **Typing personal data into the box:** It's not stored or logged (R8). The only risk is the in-memory request, and request-body logging must stay off (see Notes for planning).
- **Working out the other person's tastes** from the deck or near-misses: R13 and R17 limit this. The residual inference is flagged as Open questions 3 and 5.
- **One person steering the deck:** Each person's picks get equal weight in step 2 (alternation). A person can push their categories in only by choosing them, and the other person can still pass on every card.
- **A third person joining to change the deck:** Blocked by the 2-person limit and R6.
- **Changing picks after seeing what the other chose:** Impossible. Picks can't be edited (R5), and nobody sees the other's picks (R17).
- **Leaving the other person stuck in "waiting for picks" forever:** The session expires after 7 days (R18). They can always start a new session from the landing page.
- **Locating or identifying someone:** Not possible. There's no location, and the activities are generic.

## Acceptance tests

### Happy path
- **AT1** (R1, R2) Given a creator on the share screen, When they tap "Pick what you're into", Then they see the picks screen with exactly 6 chips (Food & drink, Entertainment, Active, Outdoors, Culture, Chill), none selected, and an empty optional text box.
- **AT2** (R1) Given a visitor on the join screen, When they tap "Join", Then they become the guest and see the picks screen, not a card.
- **AT3** (R3) Given the picks screen, When the participant selects 2 chips, Then Continue is disabled and the hint reads "Pick 1 more". When they select a 3rd, Then Continue is enabled. When they deselect one, Then it's disabled again.
- **AT4** (R9) Given the creator submits picks and no guest has joined, Then they see the waiting-for-picks screen with the share link. Given the guest has joined but not submitted, Then the creator's screen says the other person is still picking, with no share link.
- **AT5** (R9, R11) Given the creator has submitted picks and is on the waiting screen, When the guest submits theirs, Then within 5 seconds the creator sees card 1 of 5 without reloading, and the guest sees card 1 of 5 immediately. Both see the same 5 cards in the same order.
- **AT6** (R15) Given both have swiped all 5 cards and both liked "Museum or gallery", Then both see the results screen with that match, as in core-loop.
- **AT7** (R15) Given both finished with zero matches, Then both see "No perfect match", the unattributed near-misses, and "Swipe again". When one taps it, Then a new session is created with them as creator, and after sharing they reach a fresh picks screen.

### Deck selection (unit tests on the pure selection function, plus one end-to-end check)
- **AT8** (R12) Given creator chips {Food & drink, Outdoors, Chill} and guest chips {Food & drink, Active, Culture}, no free text, When the deck is built, Then it contains exactly the 5 Food & drink activities.
- **AT9** (R12) Given creator chips {Culture, Chill, Outdoors} and guest chips {Culture, Active, Entertainment}, no free text, When the deck is built, Then it contains all 3 Culture activities, 1 activity from Chill or Outdoors, and 1 from Active or Entertainment.
- **AT10** (R12) Given creator chips {Food & drink, Entertainment, Active} and guest chips {Outdoors, Culture, Chill} (no overlap), When the deck is built, Then it has 5 cards, with 3 from one person's categories and 2 from the other's, and no category appears twice before every one of that person's categories has appeared once.
- **AT11** (R7, R12) Given creator chips {Food & drink, Culture, Chill} with free text "bowling or karaoke", and guest chips {Active, Entertainment, Outdoors}, When the deck is built, Then "Bowling" and "Karaoke" are both in it, ranked as both-interested (creator through free text, guest through chips).
- **AT12** (R12) Given both people chose the same 3 categories, which have 10 activities between them, When the deck is built, Then it has 5 cards from those categories spread by rotation: no category has 3 cards while another of the 3 has fewer than 1.
- **AT13** (R12) Given a test catalogue where both people's interests cover only 3 active activities, When the deck is built, Then it has those 3 plus 2 activities neither picked.
- **AT14** (R12) Given only 4 active activities in the catalogue, When the deck is built, Then it has those 4 cards and the counter reads "n of 4".
- **AT15** (R12) Given an activity in a chosen category has been retired (active = false), When the deck is built, Then that activity is not in it.
- **AT16** (R13) Given the same session's picks, When the deck is built twice, Then both results are identical. Given two sessions with identical picks, When 20 such pairs are built, Then at least two decks differ in content or order.
- **AT17** (R13) Given AT9's picks, When 20 sessions are built, Then the 3 Culture cards are not always in positions 1–3.

### Free text
- **AT18** (R7) Given free text "Bowling!! maybe CLIMBING", When submitted, Then "Bowling" and "Indoor climbing" are the matched activities.
- **AT19** (R7) Given free text "movies", Then "Movie at the cinema" matches (trailing "s" ignored). Given "the new spa", Then "Spa or massage" does not match ("spa" is under 4 letters) and nothing else matches either.
- **AT20** (R7) Given free text "something fun with Sam, call 07700 900123", When submitted, Then no activity matches ("something" is on the stop-list).
- **AT21** (R8) Given a participant submits free text "call me on 07700 900123", When the database is inspected and the server logs for that request are read, Then the text (and the number) appears in neither. When either participant reloads any screen, Then the text is not shown.
- **AT22** (R4) Given the text box, When 250 characters are pasted, Then it holds 200. Given a crafted request with 201 characters after trimming, Then the server rejects it and stores nothing. Given exactly 200, Then it's accepted. Given "   " only, Then it's treated as no text.

### Validation and access control
- **AT23** (R3) Given crafted submissions with 2 chips, 7 values, a duplicated chip, or the value "nightlife", Then each one is rejected and no picks are stored.
- **AT24** (R5) Given a participant has submitted picks, When they send a second submission with different chips (two tabs, or a crafted request), Then the stored picks are unchanged. If the deck has been built, it is unchanged too.
- **AT25** (R6) Given a session with creator and guest, When a third browser posts a picks submission for that code, Then it gets the "full" screen and nothing is stored.
- **AT26** (R6) Given an expired session, When either participant submits picks, Then they see the expired screen and nothing is stored.
- **AT27** (R6) Given a participant of session X, When they post a picks submission for session Y's code, Then they're treated as a visitor of Y (join or full), and X and Y are unchanged.
- **AT28** (R10) Given the creator has submitted picks and the guest hasn't, When the creator sends a crafted swipe for any activity, Then it's rejected and nothing is stored.

### Privacy
- **AT29** (R16, R17) Given both have submitted picks, When either participant views any screen (waiting, swipe, results) or inspects the page HTML or the server action responses, Then none of the other person's chips, free-text matches or "chosen because" information appears.
- **AT30** (R17) Given the guest is on the waiting-for-picks screen, Then it says only that the other person is still picking, and nothing about which chips they're considering.

### Concurrency, failure, expiry, existing sessions
- **AT31** (R14) Given both participants submit picks within the same second (simulated concurrently), Then exactly one deck is stored and both participants see the same first card.
- **AT32** (R14) Given both picks are stored but the deck build failed (simulated), When either participant reloads or their waiting screen polls, Then the deck is built and both reach card 1.
- **AT33** (R18) Given the creator submitted picks and the guest never did, When the link is opened 7 days and 1 minute after creation, Then both see "This session has expired". At 6 days 23 hours, the creator still sees the waiting-for-picks screen. After cleanup runs, the session's picks no longer exist.
- **AT34** (R19) Given a session created before this feature, with a 25-card deck and a creator on card 10, When the creator reopens the link after deploy, Then they see card 11 of 25, with no picks screen. The guest joining that session goes straight to card 1 of 25.
- **AT35** (R20) Given the whole flow, Then no step asks for a name, email, phone or location, and the free-text box is labelled optional, with the privacy note from *Proposed copy*.
- **AT36** (R2) Given the picks screen with only a keyboard, When the participant tabs to a chip and presses Space or Enter, Then it toggles, and a screen reader announces it as selected or not selected.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1, AT2 |
| R2 | AT1, AT36 |
| R3 | AT3, AT23 |
| R4 | AT22 |
| R5 | AT24 |
| R6 | AT25, AT26, AT27 |
| R7 | AT11, AT18, AT19, AT20 |
| R8 | AT21 |
| R9 | AT4, AT5 |
| R10 | AT28 |
| R11 | AT5 |
| R12 | AT8, AT9, AT10, AT11, AT12, AT13, AT14, AT15 |
| R13 | AT16, AT17 |
| R14 | AT31, AT32 |
| R15 | AT6, AT7 |
| R16 | AT29 |
| R17 | AT29, AT30 |
| R18 | AT33 |
| R19 | AT34 |
| R20 | AT35 |

## Proposed copy
- Share screen button (replaces "Start swiping"): **Pick what you're into**
- Picks screen heading: "What are you up for?" Sub-line: "Pick at least 3. You'll only swipe on a handful of ideas."
- Chips: 🍜 **Food & drink** (food-drink) · 🍿 **Entertainment** (entertainment) · 🎳 **Active** (active) · 🌳 **Outdoors** (outdoors) · 🎭 **Culture** (culture) · ☕ **Chill** (chill)
- Hint below 3: "Pick 2 more" / "Pick 1 more"
- Text box label: "Anything specific? (optional)". Placeholder: "e.g. bowling, karaoke, something cosy". Helper text: **"Only used to choose your cards, then thrown away. The other person never sees your picks or what you type."**
- Button: **Continue**
- Waiting for picks (guest not joined): "Nice. Now send this to the person you're deciding with." plus share controls
- Waiting for picks (guest joined): "Nice. Waiting for the other person to pick…"
- Join screen sub-line (updated): "Pick what you're into, swipe a few ideas; you'll only see what you *both* like."

## Notes for planning (non-binding; for the senior-developer)
These record what the codebase implies. The plan decides the details.
- **Schema (new migration):** a table for each participant's picks (chips plus matched activity ids, one row per participant, deleted with the participant or session). It gets RLS with no policies and no grants, a pgTAP test in `supabase/tests/` (RLS on, anon and authenticated denied, one row per participant, only the 6 categories, 3–6 chips), and `db:types` regenerated. `sessions.deck` is currently `not null check (cardinality(deck) > 0)`. It has to allow "not built yet" (for example nullable, still non-empty when set), and the build has to set it only while it's still unset, so that concurrent builds can't overwrite each other (R14). The fixed per-session randomness (R13) can come from the session id, so no new column is needed. Existing sessions keep their deck (R19). `db-cleanup` needs no change if picks cascade with the session.
- **Deploy order:** run `npx supabase db push` on the hosted project before merging. The relaxed `deck` constraint is backwards-compatible with the running code.
- **Pure functions in `src/lib/core/`:** `selectDeck(activities, creatorInterest, guestInterest, seed)` for R12 and R13; `matchFreeText(text, activities)` for R7, including the stop-list; a Zod schema for the picks input in a non-`"use server"` module (R3, R4). All of these are unit-tested against AT8–AT20 and AT22–AT23.
- **`resolveView`:** It gets new inputs: whether the deck exists, whether the caller has submitted picks, and whether the other participant has (booleans only, never their content). It gets new views: `picks` and `waiting_picks`. `share` stays for a creator with no guest and no picks submitted. `swipe`, `waiting` and `results` require a deck. A session with a deck from creation (R19) skips straight to the existing rules. The `?swipe=1` skip-share flag becomes "go to picks".
- **Server Actions:** a new `submitPicks` acts only when `loadSessionView` returns `picks`. It must not pass the free text to `console.*`, and must not echo it in errors. Building the deck happens in the action, plus a repair path on page load or poll for R14. `recordSwipe` already rejects any view other than `swipe`, which covers R10 once `resolveView` requires a deck. `createSession` stops building the deck.
- **Views:** add `views/picks.tsx` and `views/waiting-picks.tsx` (it reuses `ShareControls` and `RefreshPoller`), and update the button on `share.tsx` and the copy on `join.tsx`.

## Assumptions
- **A1:** The creator picks after the share screen, using the button that used to say "Start swiping". The share link stays visible on the waiting-for-picks screen, so they can share before or after picking. (Open question 6.)
- **A2:** Free-text matching uses activity **titles only**. Blurbs are too noisy ("something", "together"). The fixed stop-list holds common filler words of 4+ letters, such as "something", "anything", "maybe", "with", "some", "really", "like", "want", "would", "could", "night", "tonight", "today", "together", "nothing". The plan finalises the list in one place in `src/lib/core/`. (Open question 2.)
- **A3:** Deck size is exactly 5, filled from the rest of the catalogue when picks cover fewer than 5. With the current catalogue and the 3-chip minimum, picks always cover at least 10 activities, so filling only happens after activities are retired. (Open question 3.)
- **A4:** There's no per-category cap. If both people pick Food & drink, a deck of 5 Food & drink cards is fine.
- **A5:** Picks (chips and matched activity ids) are kept until the session is deleted, not deleted as soon as the deck is built. They hold no personal data, and keeping them is simpler. (Open question 7.)
- **A6:** Nothing new is added to the results screen: no "you both like Culture" summary, because that would reveal picks.

## Open questions
1. **Shared vs per-person decks.** Today matches are the overlap of one shared deck. If each person's 5 cards came only from their own picks, the overlap would be close to zero.
   - (a) **One shared 5-card deck built from both people's picks, after both have submitted (recommended).** The first person to submit waits on a waiting-for-picks screen. The selection rules are R12: both-interested first, then alternating one-person-interested, then filler, with a per-session shuffle. If the second person never submits, the session expires at 7 days.
   - (b) Per-person decks of 5, matching only on cards that happen to appear in both. Overlap would be rare. Not recommended.
   - (c) A shared deck built from the creator's picks only, so the guest skips the picks screen. Faster for the guest, but one-sided.
   - (d) A shared deck of about 8, built from both, where each person swipes only the cards that fit their own picks. Complex, and fewer common cards.
2. **What the free-text box does in this milestone.**
   - (a) **Keyword-match against activity titles at submission. Store only the matched activities, never the text (recommended).** It's simple, it does something visible, and it keeps personal data out of storage. It's crude: "pottery" won't find "Try a class".
   - (b) The same, plus a hand-curated keyword list per activity (e.g. "pottery, painting, dance" for "Try a class"), added by migration. Better recall, but it's catalogue work.
   - (c) Store the text but don't use it yet (for future card generation). It would hold possible personal data for no current purpose, conflicting with principle 1. Not recommended.
   - (d) Show the box but discard the text unused. Misleading to users. Not recommended.
3. **Deck size, and fewer than 5 matching activities.**
   - (a) **Always exactly 5, filled with activities neither person picked when picks cover fewer than 5 (recommended).** With today's catalogue, this never triggers.
   - (b) Exactly 5 from picks only, and a shorter deck if fewer match.
   - (c) A larger deck, e.g. 7 or 8: better odds of a match, and a longer near-miss list, which makes picks harder to deduce, but slower.

   Related: with 5 cards, the unattributed near-miss list reveals more per card about what the other person liked (the tradeoff accepted for core-loop). Keep near-misses as they are (recommended), or show them only when there are at least 3?
4. **Chip set.**
   - (a) **6 chips, one per existing category (recommended).** No catalogue change.
   - (b) 10–12 finer chips (e.g. food out / cook at home / drinks / games / music / shows), which needs a new tag on every activity by migration. Sharper filtering.

   Note: with only 6 chips, the 3-chip minimum means every person covers at least half the categories, so filtering is coarse. Do you want to keep the minimum at 3 with 6 chips, or lower it to 2?
5. **Inference from the deck.** The shared deck shows that the other person probably picked a category you didn't, even though their chips are never shown and the order is shuffled.
   - (a) **Accept it, as the near-miss deducibility was accepted in core-loop (recommended).** It reveals category interest, not a yes or no on an activity.
   - (b) Lower it by always adding at least 1 filler card neither person picked, so "they must have picked it" is never certain. That costs one relevant card.
6. **When the creator picks.**
   - (a) **Share screen first, then "Pick what you're into", with the share link repeated on the waiting screen (recommended).** It's the smallest change to the existing flow.
   - (b) Picks first, then the share screen. The creator has to commit before sharing, and it's one more step before the link.
7. **Retention of picks.**
   - (a) **Keep chips and matched ids until the session is deleted, at most about 8 days (recommended).** Simpler, and no personal data.
   - (b) Delete them as soon as the deck is built. Slightly more minimal, but it's an extra write and harder to debug.
8. **Legal and consent check (for you, not decided here).** The free-text box invites people to type anything, including someone else's details. The spec never stores or logs it, but it does pass through the server (Vercel) in memory. Do you want a privacy notice, or a line in one, covering this before launch? We aren't drawing a legal conclusion here.

## History
- 2026-11-12 draft written (fresh; no earlier partial spec was found in this folder)
