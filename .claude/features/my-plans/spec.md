# My Plans: saved upcoming and past plans, with invites

Status: shipped <!-- draft → approved (user only) → building → shipped -->
Slug: my-plans
Build order: owner's build order 6 of 10 (GitHub issue #18)
Depends on: accounts (identity, account area, deletion R30/R33), bottom-nav (Plans tab, `AppShell`), plan-setup (occasion, group size, time window, summary line, share link and nudge), planner (stored day `plan_day`, used to split Upcoming from Past), async-swipe and plan-setup PR 2 (per-participant view rules, rounds, groups of 1 to 6, the 70% match rule), real-places (pool place IDs, Place Details fetched fresh, Google attribution). Issue #8 (group step: saved friend/group profiles) is **not built**; this slice's "invite" is today's share link (D3).

## Summary
A signed-in account holder can save a plan they are in (as creator or guest) to **My Plans** at `/account/plans`, reached from a link on the landing page. The list has **Upcoming** and **Past** sections. A plan whose session still exists shows its summary line, area and status, can be opened on the current device (after a confirmation, "Open here" moves the holder's seat there, and the old browser is told the plan is now open elsewhere) and, while seats are open, offers the existing share link as its invite. A plan whose session has been deleted stays in Past as a small account-owned snapshot (occasion, day, time, group size and its matches as catalogue IDs, or Google place IDs with our own place kind) until the holder removes it or deletes the account.

This is the first spec to link an account to a session, the first to keep anything from a session beyond its 7 days, and the first to move a seat between devices. Session screens still never read the sign-in.

Invites through saved friend profiles (#8) are under *Later*.

## Decisions (user, 2026-11-27)
- **D1 Past keeps a minimal account-owned snapshot (Q1 option b).** It holds the occasion, day, time window, group size and the plan's matches as catalogue IDs and Google place IDs, and nothing else. Place details are fetched fresh on view. No area text or other Google content is stored; only place IDs (with our own place kind beside each, D15). It needs a new principle 5 exception.
  - **D1a Kept until removed.** The snapshot stays until the holder taps Remove or deletes the account, like My interests. There is no time-based purge. Account deletion removes it in the same operation.
- **D2 Saving is an explicit "Save to My Plans" button plus a one-time save code (Q2 option a).** The code lasts 10 minutes, is never in a URL and is rate-limited; the person signs in first if needed. Accounts R2 and R3 are amended as drafted (see the privacy review).
- **D3 Invite shares the existing session link (Q3 option a)**, only while seats are open.
- **D4 "Open here" moves the seat to the current device (Q4 option b).** A signed-in holder opening a saved plan from My Plans on another device can move their seat there. The seat's token is replaced. One device per seat. This replaces the draft's plain-link Open (old Assumption A5) and its second-seat risk for the holder's own use. *What the old device sees is amended by D9.*
- **D5 Any participant can save (Q5 option a)**, creator or guest. Each person's My Plans shows only their own seat.
- **D6 Owner access to password testers' plans is accepted for beta (Q6 option a).** Password testers are told in person, and it goes on the before-leaving-beta legal review list.
- **D7 The list lives at `/account/plans` (Q7 option a)**, with a static "My Plans" link on `/`. The Plans tab is current on both.

## Decisions (user, 2026-11-27, second round)
- **D8 "Open" always confirms on My Plans before moving (Q1 option a).** "Open this plan here? If it's open on another phone or browser, it moves here and stops working there." with "Open here" and "Cancel". No new session screen for the confirmation. Replaces old Assumption A9.
- **D9 The old browser is told its seat moved (Q2 option b; amends D4's "visitor view only").** That browser alone shows "This plan is now open on another phone or browser." The session side recognises a replaced secret by a hash kept until the session is deleted, and `resolveView` gains a `moved` view. What the screen shows and refuses is in R26 and R37 (D13, D14). A browser without a cookie, or with an unrelated one, sees what it sees today.
- **D10 The owner moving password testers' seats is accepted for beta (Q3 option a).** With D6 the owner can sign in as a password tester, so the owner can also move a tester's seat, see that seat's results and swipe as them. Testers are told in person, and it goes on the before-leaving-beta legal review list.
- **D11 Matches are recorded in the snapshot when results are final (Q4 option a).** At save if they already are, otherwise right after the last person finishes, for every saved seat of that session, after the response to the last finisher has been sent. Replaces old Assumption A10.
- **D12 A shared browser refuses the move and opens its own seat (Q5 option a).** If this browser already holds a different seat in the same plan, nothing moves, the browser's own seat opens, and it shows "This browser already has its own place in this plan." Replaces old Assumption A11.
- **D13 The browser a seat moved away from can't join again (Q1 option a).** The moved screen has no join button, and a join from a browser holding a replaced secret is refused (R26). The person can't become two seats by accident, and the screen hides whether seats are open. Someone else sharing that browser can join only once its cookie is gone. Replaces old D13.
- **D14 The moved screen lasts until the session is deleted (Q2 option a).** Moved markers are kept until the session is deleted (at most 7 days plus up to a day), holding only the session reference and a hash of a dead secret, so the old browser's screen stays consistent for the link's whole life. No time-based purge. Replaces old D14.

## Decisions (user, 2026-11-27, from planning)
- **D15 Our own place kind is kept beside each saved place ID.** The snapshot stores each match's catalogue ID, or its Google place ID **and our place kind** (our own classification from the pool, not Google content). A past place Google can't load still shows its kind's label and art and a working "Open in Google Maps" (R16, R28). Amends D1's "only place IDs": the Google content kept is still only the place ID.
- **D16 The account sign-in subtitle changes** from "Optional. Save things for next time. We keep your email and name, nothing else, and never link them to your sessions." to "Optional. Save things for next time. We keep your email and name, and a plan only when you save it." (proposed copy; amends accounts R2/R3 copy, see the privacy review).
- **D17 A plain sign-in started on My Plans returns to My Plans** (R3), not only a sign-in that completes a pending save (R7).

## Problem & users
- **Creator:** creates a plan, shares the link, and today has to keep the link somewhere (a chat, browser history) to find the plan again. Nothing lists the plans they started, and a week later nothing of the plan is left.
- **Guest:** joins from a link in a chat; the only way back is that link, on that browser.
- **Account holder:** has an account (accounts, My interests) that holds nothing about plans, so the Plans tab only creates new ones.
- **Visitor:** not a user of this feature. A visitor's join, full, expired and not-found screens must not change (principle 4).

What goes wrong today: plans are reachable only through the link, only on the browser that joined, and the account deliberately knows nothing about them (accounts R3: "no session, participant, pick, swipe, pool or result record may reference an account"). This spec is the "later spec that explicitly justifies" a link (principle 1, accounts exception), so it says exactly what is linked and kept, who sees it and how it is deleted.

## Scope
**In scope**
- A "Save to My Plans" button on four session screens (share, done, places waiting, results), the same for every participant, signed in or not.
- A one-time, 10-minute save hand-off from the session page to the account area, including signing in first when signed out.
- The My Plans screen: Upcoming and Past sections; rows read live while the session exists (summary line, area, status, Open here, Invite, Remove); rows from the snapshot once the session has ended (summary line, Show matches, Remove).
- "Open here": moving the holder's seat to the current browser through a one-time move code, after a confirmation on My Plans, with the old browser losing the seat and seeing a "now open on another phone or browser" screen.
- The account-owned snapshot, recorded at save and when results become final, kept until Remove or account deletion.
- A static "My Plans" link on the landing page; the Plans tab is current on both the landing page and My Plans.

**Out of scope** (this feature)
- Saving automatically at create or join (D2).
- Copying anything into the account beyond the snapshot fields of D1 (no area text, place names, photos, hours, "Your plan" blocks, near-misses, counts or swipes). Any change to session retention.
- Showing results, matches, "Your plan" or place details for a plan whose session still exists; those stay on the session link.
- Photos on past plans' matches.
- Invites to saved friends or groups, contact lists, invite by email or phone, notifications or reminders (#8, and "no email sent by the app").
- Joining a second seat from the holder's account, or more than one device per seat.
- Editing a plan, renaming it, or choosing a new day.
- Counts of people, names, or who has finished in the list.
- Sign-in, or account status, on any session screen.

**Later**
- Invites through saved friend or group profiles (#8), once that group step exists.
- Photos for past plans' matches (needs a photo route outside the session).
- Viewing results and "Your plan" from My Plans without opening the session link.
- A Plans hub screen (Create new plan / My Plans) if the landing link proves too hidden.

## User stories
- As a creator with an account, I want to save the plan I just created so that I can find its link again and send it to more people later.
- As a guest with an account, I want to save a plan I joined so that I can come back to it without searching the chat.
- As a holder who started on my phone, I want to open a saved plan on my laptop and carry on there.
- As an account holder, I want to look back at what we matched on past plans after the plan itself is gone.
- As a participant without an account, I want the session to work exactly as today, with a Save button I can ignore.
- As someone in a plan, I want nobody else in it to learn whether I saved it, moved it or have an account.

## Requirements
**Where it lives**
- **R1** The system must show My Plans as a screen in the account area at `/account/plans`, with the bottom nav and the "Plans" tab marked current (amends bottom-nav R5, which marks Plans current only on `/`).
- **R2** The landing page must show one static "My Plans" link (proposed copy) below the Start button, identical for everyone whatever their sign-in state. The landing page must stay static: it never reads the sign-in or any cookie (bottom-nav R7, accounts A1).
- **R3** A signed-out person opening My Plans must see the existing account sign-in screen with one extra line explaining My Plans (proposed copy). No plan, count or hint of saved plans is shown before sign-in. A sign-in (Google or password) started from this screen must end on My Plans, not the account page (D17). The sign-in screen's subtitle, wherever it shows, must read "Optional. Save things for next time. We keep your email and name, and a plan only when you save it." (proposed copy; D16).

**Saving a plan**
- **R4** A "Save to My Plans" button (proposed copy) must appear for every participant, creator or guest, on the share, done (waiting), places waiting and results screens, in every group size including solo. It must look identical whether or not the person is signed in or has an account. It must not appear on the join, picks, "getting your cards ready", swipe, full, expired or not-found screens, nor for a visitor.
- **R5** Session screens, session actions and session routes must still never read the sign-in, and the sign-in cookies must still never be sent to session paths. Tapping Save must hand proof of the caller's seat to the account area as a one-time save code that:
  - works once;
  - expires 10 minutes after the tap;
  - is never put in a URL, page title, log, analytics event or share text;
  - identifies only the seat, never the device or the person.
- **R6** When the person is signed in, a valid save code must save the plan and open My Plans with the notice "Saved to My Plans." (proposed copy).
- **R7** When the person is signed out, the account area must show the sign-in screen with "Sign in to save this plan." (proposed copy). If they sign in (Google or password) within the save code's 10 minutes, the plan must be saved and My Plans opened with the same notice. If the code has expired or was already used, My Plans opens with "That save didn't go through. Go back to the plan and tap Save again." (proposed copy) and nothing is saved.
- **R8** A seat can be saved to at most one account. Saving a seat that is already in this account's My Plans must change nothing and show "Already in My Plans." (proposed copy). Saving a seat already saved to a different account must save nothing and show the generic failure copy of R7, never revealing that another account exists.
- **R9** At most 10 save taps per seat per hour must create a save code; beyond that, the session screen shows "Too many tries. Try again in a while." (proposed copy) and nothing is created.
- **R10** Saving, moving (R21–R27) and recording the snapshot (R29) must change nothing that any other participant sees, and nothing the saver sees on the session screens (the Save button stays; tapping it again leads to "Already in My Plans."). No session screen, response, poll or count may differ depending on whether anyone has saved or moved the plan, with one exception: the browser a seat moved away from sees the moved screen (R26).
- **R11** A save code for a session that has ended (expired or deleted) by the time it is used must save nothing and show the generic failure copy of R7.

**The list**
- **R12** My Plans must list every saved plan of the signed-in holder, whether its session still exists or has ended, and nothing else. Saved plans of other accounts are never shown.
- **R13** A plan is **Past** when its session has ended (expired or deleted) or it has a stored day earlier than the holder's device date. Every other plan is **Upcoming** (Assumption A4). Upcoming is ordered by day, earliest first, plans with no day last, then newest saved first. Past is ordered by day, most recent first; a plan with no day is placed by the date it was saved. An empty section is not shown.
- **R14** A row for a plan whose session hasn't ended must show exactly:
  - the plan's summary line as the session screens show it (occasion, group size, day, time; plan-setup R8, planner R32). A session from before the setup questions (no occasion) has no summary line, so its row shows "A plan · N people" (proposed copy; N is the group size) instead, on live and ended rows alike;
  - the area text, when the session has one;
  - one status: "Your turn" (the holder still has picks or swiping to do in the current round), "Waiting for the others" (the holder is done and not everyone has finished), or "Results are in" (everyone has finished). Proposed copy.

  The status must be what the session itself would tell that seat at that moment. No such row shows counts, names, matches, near-misses, swipes, picks, free text, place details or photos.
- **R15** A row for a plan whose session has ended must show the summary line from the snapshot (no area) and exactly one of:
  - "Show matches" (proposed copy), when the snapshot has matches;
  - "No matches this time." (proposed copy), when everyone finished and there was no match;
  - "This plan ended before everyone finished." (proposed copy), when results never became final.

  It has no status, Open here or Invite.
- **R16** Tapping "Show matches" must show that plan's snapshot matches in results order, and nothing else:
  - a catalogue match shows our own title and category art;
  - a place match shows the details a results row shows today except the photo (name and the fields of today's details mask, no opening hours), fetched fresh from Google for that plan only, with the "Google Maps" attribution text and link;
  - a place that can't be loaded shows the results row's couldn't-load state (the label and art of our stored place kind, "Couldn't load details." and a working "Open in Google Maps" built from the place ID; D15) plus a "Try again" button, which today only the card's couldn't-load state has. Try again refetches that one place.

  Fetched details are never stored, cached or logged. No counts, near-misses, "Your plan" blocks or names are shown. At most 20 Show matches or Try again requests per account per hour reach Google; beyond that, "Too many tries. Try again in a while." shows (Assumption A13).
- **R17** An Upcoming row whose session has open seats (fewer joined than the group size) must offer "Invite": the session's existing share controls (copy link, and share where the device supports it), with the same share text as the session's own share screen. No Invite is shown on Past rows, full sessions or solo sessions.
- **R18** Each row must have "Remove" (proposed copy), which deletes the saved plan and its snapshot.
  - For a plan whose session still exists, one tap removes it and shows "Removed from My Plans. The plan itself isn't affected." (proposed copy). It can be saved again from the session.
  - For a plan whose session has ended, Remove first asks "Remove this plan? You can't get it back." with "Remove" and "Cancel" (proposed copy; Assumption A7), since it can't be saved again.

  The session, the seat and everyone's swipes are unchanged either way.
- **R19** With no saved plans, My Plans must show an empty state (proposed copy) and a link to create a plan (`/`).
- **R20** Loading My Plans must make no Google Places and no OpenAI request, and fetch no place details or photos. Only Show matches and its Try again (R16) call Google, and only Place Details.

**Open here (moving the seat)**
- **R21** A row for a plan whose session hasn't ended must have "Open" (proposed copy). Tapping it shows an inline confirmation, "Open this plan here? If it's open on another phone or browser, it moves here and stops working there." with "Open here" and "Cancel" (proposed copy; D8). The confirmation shows every time, because the account area can't tell which browser holds the seat (the seat cookie is never sent to it). "Cancel" closes it and changes nothing. "Open here" opens the session on this browser as the holder's seat:
  - if this browser already holds that seat, nothing changes and the session opens;
  - otherwise the seat moves to this browser (R22).
- **R22** Moving a seat must give it a new device secret and make the old one stop working at once, so exactly one browser holds the seat. The seat keeps its picks, swipes, round progress, live-match state and results. The group size, joined count, finished counts and every other participant's view and responses are unchanged (R10). The new secret is created, stored (hashed) and set as this browser's participant cookie only by a request to that session's own link (path `/s/<code>`, in a Route Handler or Server Action there), so the account area never sees or writes a seat's secret, and session code never reads the sign-in. The new cookie keeps today's properties (httpOnly, path `/s/<code>`) and lasts until the session expires.
- **R23** Only the signed-in holder whose My Plans has that saved plan can move its seat, and only while the session hasn't ended. The account area hands the move to the session link as a one-time move code that:
  - is created only after the account area has checked the sign-in (`getUser()`) and that the saved plan belongs to the holder;
  - works once;
  - expires 60 seconds after the tap (Assumption A14);
  - travels only in an httpOnly cookie sent only to that session's link, and is cleared when used;
  - is never put in a URL, page title, log, analytics event or share text;
  - identifies only the seat, never the account or the person.

  A request to the session link with no valid move code moves nothing.
- **R24** If this browser already holds a different seat in the same session, nothing must move, and the session opens as the seat this browser already has, with the notice "This browser already has its own place in this plan." (proposed copy; D12). Nobody loses a seat. The session page learns to show this notice from the non-secret query parameter `?seat=own` on the session link, which carries no code, token, seat, account or setup answer (analytics already drops query strings and masks the code). This is the only thing from My Plans that may ever appear in a URL; save codes, move codes, seat secrets and everything else stay out of URLs (R5, R23, R35). A browser whose cookie holds only a replaced secret (R37) doesn't count as holding a seat, so the move goes ahead there.
- **R25** At most 5 moves per seat per hour must be started (move codes created); beyond that, My Plans shows "Too many tries. Try again in a while." and nothing moves.
- **R26** After a move, the session link must show the old browser the **moved** screen (D9), and only that browser:
  - it shows the occasion, as the join screen does, and "This plan is now open on another phone or browser." (proposed copy), plus a link to `/` ("Start a plan");
  - it shows nothing else: no join button, no share controls, no Save button, no summary line, area, day, time, status, counts, results or place cards, and nothing that says whether seats are open or the group is full (D13). It reveals no more than the join screen already shows any visitor;
  - it never mentions an account, sign-in or My Plans (R34);
  - an expired session shows the expired screen and a deleted one the not-found screen, as for anyone; those checks come before the moved check.

  The old browser cannot take any seat from the moved screen: a join, pick submission or swipe from a browser whose cookie holds a replaced secret is refused and returns the moved screen, so the move can never turn one person into two seats. (A browser that has lost or cleared that cookie is a plain visitor again, like any visitor with the link.) If the old browser is mid-session when the seat moves:
  - swipes and picks saved before the move stay with the seat;
  - its next swipe, pick submission or "Start swiping" is refused and its screen changes to the moved screen; the swipe isn't saved and triggers no live match;
  - its next poll (done, places waiting or "getting your cards ready" screen) returns the moved screen, and polling stops;
  - its card and photo requests are refused exactly as for a visitor;
  - the new browser continues from the seat's next unswiped card.
- **R37** The system must recognise a replaced secret, and only on that session's link:
  - when a seat moves, the hash of its old secret is kept as a "moved" marker for that session, holding only the session reference and the hash (no seat, account, device or time beyond what deletion needs; D14);
  - every replaced secret of every move is kept, so a seat moved twice shows the moved screen on both earlier browsers;
  - a browser whose cookie matches the seat's current secret sees that seat as today, even if an earlier secret of that browser was replaced (moving a seat back to a browser gives it a fresh secret);
  - a browser with no participant cookie, or one matching neither a current nor a replaced secret, sees exactly what it sees today (join, full, expired, not found);
  - markers are deleted with their session, never earlier;
  - the marker is written and read only by session code; the account area never sees it.
- **R27** A move whose code has expired, was already used, or whose session has ended must move nothing; the session link shows this browser what it shows it today, with no extra message.

**Snapshot and retention**
- **R28** A saved plan must store only: the auth user ID, the time it was saved, the link to the seat (while the session exists), and the snapshot: occasion, day, time window, group size, and the matches in results order, each as a catalogue ID or as a Google place ID with our own place kind (D15). It must never store the area text, place names or other Google content, counts, near-misses, individual swipes, picks, free text, the session code, or anything about the other participants.
- **R29** The snapshot's setup fields must be recorded at save (they can't change). Its matches must be recorded only once the session's results are final (everyone has finished the last round they swipe), exactly as that seat's results screen shows them:
  - at save, when results are already final;
  - otherwise when results become final, for every saved seat of that session, after the response to the last finisher has been sent, so no response or its timing depends on it (D11). This write runs in the session's finishing step, which never reads the sign-in.

  No match is recorded before everyone has finished.
- **R30** When the daily cleanup deletes a session, the link from each saved plan to its seat must be removed with it; the saved plan and its snapshot stay.
- **R31** A saved plan must be kept until the holder removes it (R18) or deletes the account, never deleted by time. Account deletion must remove every saved plan and snapshot in the same operation as the rest of the account (accounts R30, R33).
- **R32** A save code or move code must be deleted when used, and every unused one must be deleted with its session or by the daily cleanup once past its expiry (10 minutes for save codes, 60 seconds for move codes), whichever is first. Moved markers follow R37 (deleted with the session). The rate-limit records behind R9, R16 and R25 (a participant ID or user ID and a time, nothing else) must be deleted by the daily cleanup once over an hour old, and those keyed by user ID must also go with account deletion.
- **R33** Deleting an account must not change any session, seat, or anyone's swipes, results or ability to continue on their device (accounts AT39).

**Privacy and separation**
- **R34** Nothing about an account (ID, email, name, sign-in state, whether a plan was saved or moved) may appear on any session screen or response, or be sent to OpenAI, Google Places or analytics. Session code must never import account code.
- **R35** The My Plans screen must not be cached anywhere (private, no store), must not be prefetched from the nav or the landing link, and must reach analytics only as the page view `/account/plans` with no query string, fragment, session code or custom event. Session links shown on My Plans are never sent to analytics.
- **R36** The only new log events are fixed names with no session code, seat, account ID, place ID or text: `my_plans_save_failed`, `my_plans_load_failed`, `my_plans_move_failed`, `my_plans_matches_failed`, `my_plans_snapshot_failed`.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Saved plan: auth user ID, saved time, link to the seat (participant) | Explicit "Save to My Plans" tap, completed in the account area | The holder on My Plans; server; owner in the database | The seat link goes when the session is deleted (R30). The rest stays until Remove or account deletion (R31) |
| Snapshot: occasion, day, time window, group size | The session's setup, copied at save | The holder; owner in the database | Until Remove or account deletion; no time limit (D1a) |
| Snapshot: matches in results order, each a catalogue ID, or a Google place ID with our own place kind (D15) | The session's final results (place kind from the pool), copied at save or when results become final | The holder (via Show matches); owner in the database | Until Remove or account deletion; no time limit (D1a) |
| Save code (random, stored hashed, tied to the seat) | Tap on Save | Server only | Used once; deleted on use, with the session, or by cleanup after 10 minutes (R32) |
| Move code (random, stored hashed, tied to the seat) | Tap on Open here | Server only; the browser holds it in an httpOnly cookie for that session's link | Used once; deleted on use, with the session, or by cleanup after 60 seconds (R32) |
| Seat's new device secret (replaces the old one; hash only in the database) | Open here | The new browser's httpOnly cookie; server stores the hash | As today: deleted with the session |
| Save-tap rate-limit records (`plan_handoff_taps`): participant ID and time | Each Save tap (R9) | Server only | Purged by the daily cleanup once over an hour old (R32) |
| Show matches rate-limit records (`plan_match_requests`): auth user ID and time | Each Show matches or Try again request that would reach Google (R16) | Server only | Purged by the daily cleanup once over an hour old; removed with the account on deletion (R31, R32) |
| Moved marker: hash of a replaced secret, tied to the session only | A completed move | Server only; its effect (the moved screen) shows only to the browser still holding that old secret | Deleted with the session (R37) |
| Shown on live rows, read live, not copied: area text, status, session link | Existing session data | Only the holder, only for seats saved to their account | As today: deleted with the session |
| Place details for Show matches (name and today's mask fields) | Google Place Details, fetched on tap | The holder | Not stored, cached or logged |
| Device date (to split Upcoming and Past) | Holder's browser | Holder's browser only | Not stored |

Not collected or stored: names, contacts, invitees, email or phone of anyone invited, area text in the account, Google content other than place IDs (the place kind beside them is our own classification, not Google content), photos, opening hours, counts, near-misses, swipes or picks copied into the account, other participants' IDs, location beyond the existing area text.

## Privacy & safety review
1. **No personal data:** changes, needs a new exception. This is the first link between an account (which carries email and name) and a session (which carries the area, day and time), and the first account-owned copy of plan data. While the session exists it ties a known person to where and when they plan to be; afterwards the snapshot keeps when they went out and what the group matched, with no area. Justified by an explicit tap only (R4–R7), limited to the fields of R28, visible only to the holder (R12). Proposed CLAUDE.md exception text, to add in the build PR:
   > - Exception (my-plans): a signed-in account holder (creator or guest) can save a seat they hold to My Plans with "Save to My Plans" on the share, done, places waiting or results screen. The seat reaches the account area as a one-time save code (10 minutes, stored hashed, 10 per seat per hour, carried only in httpOnly cookies, never in a URL). A saved plan stores the auth user ID, the saved time, the participant ID (removed when the session is deleted) and a snapshot: occasion, day, time window, group size and the final matches as catalogue IDs, or Google place IDs with our own place kind, recorded only once everyone has finished. Never the area text, place names or other Google content, counts, near-misses, swipes, picks, free text, the session code or anything about other participants. My Plans (`/account/plans`) shows it only to the holder: rows of live sessions read the summary line, area and status from the session; rows of ended sessions show the snapshot, and "Show matches" fetches Place Details fresh (no photos or hours; never stored, cached or logged). "Open here" moves the seat to the current browser: the account area creates a one-time move code (60 seconds, stored hashed, 5 per seat per hour) in an httpOnly cookie scoped to `/s/<code>`, and a request to the session link replaces the seat's token. The old token's hash is kept with the session (deleted with it) so that browser alone sees "This plan is now open on another phone or browser." with the occasion and nothing else, and can't join. Session code never reads the sign-in or imports account code, and the account area never sees a seat's token. Nothing about saving or moving is visible in the session.
   - Amends accounts R2 ("never … offer"): session screens now offer saving, which needs an account. They still never require or prompt sign-in, and never say "account" or "sign in" (R4; the existing scan stays).
   - Amends accounts R3 ("no session … record may reference an account"): the saved plan references a participant while the session exists, and the snapshot copies setup and match references into the account. Nothing else does.
   - With both amendments, the account sign-in screen's subtitle "Optional. Save things for next time. We keep your email and name, nothing else, and never link them to your sessions." stops being true and becomes "Optional. Save things for next time. We keep your email and name, and a plan only when you save it." (proposed copy; D16).
   - **Owner access (D6, accounts D18):** the owner knows every password tester's password, so the owner can see a password tester's My Plans (area, day, time while live; snapshots after) and can move a tester's seat to the owner's device, then see that seat's results and swipe as the tester (D10); the tester's browser then shows the moved screen. The owner can already read and change all of it in the database. Accepted for beta (D6, D10); testers are told in person about both; both are on the before-leaving-beta legal review list.
2. **Nobody sees anyone else's individual swipes:** complies. Live rows carry no matches, likes or counts (R14). The snapshot holds only matches, which are what the holder's own results screen showed: no counts, no near-misses, no names, no mark for unanimous ones (R28). In groups of 4 to 6 a match can include someone's pass, and nothing in the snapshot reveals whose.
3. **Results only after everyone finishes:** complies. Status is exactly what the session would tell that seat (R14). Matches are recorded only once results are final (R29) and shown only on ended rows (R15, R16). A plan that ended before everyone finished keeps no matches.
4. **Unguessable links; exact group size; visitor sees only the occasion:** complies. Saving needs a seat (R5); a forwarded link isn't enough. Moving never adds a seat: one device per seat, and the joined count is unchanged (R22). Only the signed-in holder of a saved plan can start a move (R23). Invite shares the existing link only while seats are open (R17). The old browser after a move sees the moved screen, which shows the occasion (what the join screen already shows) and less than a visitor sees: not even whether seats are open (R26). It can't join from there, so a move never becomes a second seat for the same person (R26). A plain visitor's screens are unchanged (R37).
5. **Short retention:** changes, needs a new exception. The snapshot outlives the session's 7 days, until Remove or account deletion (D1a, R31). Everything else (seat link, codes, moved markers, live data) goes with the session or sooner (R30, R32, R37). Proposed CLAUDE.md known-exception text, to add in the build PR:
   > - Known exception (my-plans): a saved plan's snapshot (occasion, day, time window, group size, and the matches as catalogue IDs, or Google place IDs with our own place kind) is account-owned and kept until the holder removes it or deletes the account, never automatically, beyond the session's 7 days. The matches reflect the whole group's choices and are kept without the other participants' consent (before-leaving-beta legal review list). Place IDs are the only Google content kept (exempt from the caching restriction, Maps Service Specific Terms 3); the area text is not kept, and details are fetched fresh on each "Show matches". Save and move codes are deleted on use, with the session, or by the daily cleanup once past 10 minutes and 60 seconds. Moved markers (hashes of replaced seat tokens) are deleted with the session. Rate-limit records (participant or user ID and time) are purged after an hour. Account deletion removes saved plans and the account's rate-limit records in the same operation.

   The "Google place content is never stored" line gains "and the place IDs in My Plans snapshots".
   - **The group's results without the others' consent:** the snapshot holds the matches only, the same list the holder already saw on their results screen; no counts, names, near-misses, swipes or participant IDs, and no session code once the session is gone, so nobody else in the plan can be identified from it. The residual is that a group's joint choices stay in one person's account indefinitely, like a screenshot of the results screen. This is a data protection question for the legal review, not concluded here.
   - **Google:** only place IDs are stored, which the Maps Service Specific Terms exempt from the caching restriction. The place kind stored beside each ID is ours (the kind we assigned when the pool was built), not Google content (D15). Whether long-held place IDs need periodic refreshing (an old ID can stop resolving; that row then shows the couldn't-load state) is for the legal review list. No area text is kept in the snapshot (ToS 3.2.3(b)). Show matches fetches no photos or hours (R16).
6. **Server-only data access:** complies. The list, save, Show matches and the start of a move run on our server under the account area; the move's completion runs on our server under the session link. The proxy covers `/account/plans` by name, never `/account/:path*`. The account area reads session data (setup, status, area) for seats linked to the holder; session code never imports account code (R34), and the move code is the only thing passed from the account area to session code (R23). The moved marker and the `moved` view live entirely in session code (R37); `resolveView` decides it from the cookie, like every other view.
7. **Analytics:** complies. Page view `/account/plans` only, no codes, no custom events (R35). The move route under `/s/<code>` is masked by the existing `/s/[code]` rule and carries no query string.

Abuse scenarios considered:
- **Controlling partner or someone with access to the account or device** sees where and when the person is going (area, day, time) for every live saved plan, and the dates and matches of past ones. Mitigations: saving is opt-in per plan (R4), Remove (R18), no area kept after the session (R28), no names or other participants shown (R14, R16). Residual risk accepted with D1.
- **Seat takeover by someone with the account:** they can move the seat to their own device (R21), then see the seat's results and swipe as the person; Only possible for a saved plan in that account; limited to 5 moves per seat per hour (R25). The person's device then says "This plan is now open on another phone or browser." (D9, R26), so a takeover is noticeable on the device that lost the seat. The person can take it back with Open here from My Plans if they have the account. Residual: someone holding the old device (rather than the account) learns that the plan was opened elsewhere, but not where, by whom, or anything about the plan beyond the occasion.
- **Moving someone else's seat:** a move code is created only for the signed-in holder of the saved plan (R23), a seat is saved to at most one account (R8), the code works once, lasts 60 seconds and is never in a URL; a request to the session link without it moves nothing.
- **Stalking / locating someone:** another participant can't learn whether someone saved or moved the plan or has an account (R10, R34). Only the holder sees their own rows.
- **Using a forwarded link to see a plan:** a visitor with the link has no seat, so they can't save it (R5) and My Plans never shows it.
- **Stealing a seat into another account:** a save code is tied to the seat, works once and expires in 10 minutes (R5). A seat already saved by one account can't be saved by another (R8), and the failure doesn't say why.
- **Shared device, two accounts:** the seat cookie belongs to the device. The first account to save keeps it (R8). Assumption A6. A browser that already holds a different seat in the session never loses it to a move (R24, D12).
- **Using the moved screen to gain a seat or learn the group's state:** the moved screen has no join button, and a join from that browser is refused (R26); it shows nothing about seats, progress or results.
- **Retaliation after rejection or a report:** nothing about saves, moves or accounts is visible in the session; the snapshot shows no one's choices, only the group's matches.
- **Harassment through invites:** Invite only shares the link the participant already has; no contact data is stored and the app sends nothing (R17).
- **Catfishing / fake profiles:** no profile is shown to anyone; not applicable.
- **Spamming:** 10 save taps per seat per hour (R9), 5 moves per seat per hour (R25), 20 Show matches requests per account per hour (R16), plus the existing Google daily quotas.

## Acceptance tests
**Happy paths**
- **AT1** (R4, R6, R12, R14) Given a creator signed in to an account on this browser who has just created a pair plan "Dinner and a bit", Tue 1 Dec, 7 PM – 10 PM, around "Shoreditch", When they tap "Save to My Plans" on the share screen, Then My Plans opens with "Saved to My Plans." and an Upcoming row shows that summary line, "Shoreditch" and "Your turn".
- **AT2** (R4, R6, R14) Given a guest signed in on their browser who has finished swiping in a group of 4 where others haven't, When they tap Save on the done screen, Then My Plans shows the plan under Upcoming with "Waiting for the others" and no count of people.
- **AT3** (R7) Given a signed-out participant on the results screen, When they tap Save and sign in with a password within 10 minutes, Then the plan is saved and My Plans shows it with "Saved to My Plans." Given the same with Google sign-in (a manual check on production), Then the same.
- **AT4** (R1, R2) Given anyone on `/`, Then one "My Plans" link shows below Start, and the landing page is byte-identical signed in and signed out. When they tap it, Then `/account/plans` opens with the "Plans" tab current.
- **AT5** (R13) Given a holder whose device date is Thu 3 Dec with live saved plans for Wed 2 Dec, Thu 3 Dec, Sat 5 Dec and one with no day, plus an ended plan for Sat 28 Nov, Then Upcoming lists Thu 3 Dec, Sat 5 Dec, then the no-day plan, and Past lists Wed 2 Dec then Sat 28 Nov. When the device date becomes Fri 4 Dec, Then Thu 3 Dec moves to Past. When the no-day plan's session expires, Then it moves to Past, placed by its saved date.
- **AT6** (R14) Given a saved live pair plan, When both have finished, Then the row shows "Results are in"; Given zero matches and the swap round started, Then the holder's row shows "Your turn" again while they have round-2 cards.
- **AT7** (R21) Given a saved live plan, When the holder taps Open, Then the confirmation "Open this plan here? If it's open on another phone or browser, it moves here and stops working there." shows with "Open here" and "Cancel", on every Open; When they tap Cancel, Then it closes, no move code is created and nothing changes. When they tap Open then "Open here" on the browser that holds the seat, Then the session opens with the view it shows that seat today, and the seat's secret is unchanged (another tab on that browser keeps working).
- **AT8** (R21, R22, R26) Given a group of 4 with 3 joined where the holder's seat is on phone A and the holder has finished round 1, When the holder signs in on laptop B, taps Open then "Open here", Then laptop B shows the seat's done screen, and phone A on reload shows the moved screen: the occasion, "This plan is now open on another phone or browser." and "Start a plan", with no join button. Given the same with a full group, Then phone A's moved screen is byte-identical to the open-seats one.
- **AT9** (R17) Given a saved live Upcoming plan of 4 with 2 joined, Then the row offers Invite, and the copied link and share text equal those of the session's share screen. Given the session fills up, Then Invite is gone on the next load. Given a solo plan, a full pair or a Past plan, Then there is no Invite.
- **AT10** (R18) Given a saved live plan, When the holder taps Remove, Then it leaves the list with "Removed from My Plans. The plan itself isn't affected.", the session and every participant's view are unchanged, and tapping Save on the session again saves it anew. Given an ended plan, When the holder taps Remove, Then "Remove this plan? You can't get it back." asks first; Cancel keeps it, Remove deletes the saved plan and its snapshot.
- **AT11** (R19) Given a holder with no saved plans, Then My Plans shows the empty state and a link to `/`.
- **AT12** (R15, R16, R30) Given a saved places plan with 2 place matches and a saved curated plan with 1 catalogue match, both of whose sessions the daily cleanup has deleted, Then each Past row shows its summary line, no area, no status, no Open and no Invite, and "Show matches". When the holder taps it, Then the curated plan shows the catalogue title and art, and the places plan shows each place's name and today's row fields fetched fresh, with "Google Maps" text and link and no photo or hours. Given an ended plan with zero matches, Then "No matches this time."; Given an ended plan where not everyone finished, Then "This plan ended before everyone finished."
- **AT13** (R29) Given a pair saved before results, When the second person finishes and results have 2 matches, Then the snapshot holds those 2 IDs in results order; Given a plan saved after results, Then the snapshot holds the matches at save; Given a curated group with zero round-1 matches, Then nothing is recorded until everyone finishes round 2, and then the round-2 matches are; Given 3 of 4 finished, Then the snapshot holds no matches.

**Access control**
- **AT14** (R3, R12) Given a signed-out person, When they open `/account/plans`, Then they see the sign-in screen with the My Plans line and no plan data. Given holder A signed in, Then holder B's saved plans and snapshots never appear, by any request, including Show matches with B's plan referenced.
- **AT15** (R4) Given a visitor on the join screen, and a participant on picks, "getting your cards ready", swipe (rounds 1 and 2), full, expired and not-found screens, Then no Save button shows.
- **AT16** (R5, R22, R34) Given the source, When scanned, Then session code imports nothing from account or sign-in modules, reads no account cookie and never contains "account" or "sign in" on session screens (existing scans still pass); no sign-in cookie has a path covering `/s`; account code never creates or sets a participant secret.
- **AT17** (R5, R11) Given someone who has only the session link (no seat cookie), When they try to start a save (crafted request), Then no save code is created and nothing is saved.
- **AT18** (R8) Given a seat saved to account A, When account B (same browser, later) completes a save for that seat, Then nothing is saved and B sees the generic failure, with no mention of another account. Given A saves again, Then "Already in My Plans." and still one row.
- **AT19** (R23, R27) Given A's saved plan, When account B (signed in, no saved plan for that seat) crafts a request to start a move for it, Then no move code is created. Given a browser with no move cookie, or a forged one, When it requests the session's move route, Then nothing moves and it sees what the link shows it today.
- **AT20** (R24) Given laptop B already holds guest seat 3 in a session, When the holder of seat 2 taps "Open here" on laptop B, Then seat 2 doesn't move, seat 2's original browser keeps it, laptop B opens as seat 3 with "This browser already has its own place in this plan.", the URL it lands on is the session link plus `?seat=own` and nothing else, and the move code is used up. Given anyone opens the session link with `?seat=own` typed by hand, Then they see only what that link shows them today plus, at most, that notice; no seat changes. Given laptop B instead holds only a replaced secret of seat 3 (seat 3 moved away earlier), Then seat 2 moves to laptop B and seat 3 is unaffected on its current browser.

**Limits and boundaries**
- **AT21** (R5, R7) Given a save code created at 12:00:00, When it is used signed in at 12:09:59, Then the plan is saved; When a second code from 12:00:00 is used at 12:10:01, Then nothing is saved and the generic failure shows.
- **AT22** (R5) Given a used save code, When it is presented again (replayed request), Then nothing changes and the generic failure shows.
- **AT23** (R9) Given a seat, When Save is tapped 10 times within an hour, Then 10 codes are created; When tapped an 11th time inside that hour, Then "Too many tries. Try again in a while." shows and no code is created; When tapped after the hour, Then it works.
- **AT24** (R23, R27) Given a move code created at 12:00:00, When the session link redeems it at 12:00:59, Then the seat moves; Given another created at 12:00:00 and redeemed at 12:01:01, Then nothing moves; Given a used move code replayed, Then nothing moves.
- **AT25** (R25) Given a seat, When 5 moves are started within an hour, Then all 5 work; When a 6th is started inside that hour, Then My Plans shows "Too many tries. Try again in a while." and no code is created.
- **AT26** (R16) Given an account, When Show matches and Try again are tapped 20 times within an hour, Then 20 detail requests reach Google; the 21st shows "Too many tries. Try again in a while." and makes no Google request.
- **AT27** (R13, R15, R21, R30) Given a saved plan whose session expires at 18:00, When My Plans loads at 17:59, Then the live row shows with Open; at 18:00, Then it is a Past row from the snapshot with no Open; a move started at 17:59:30 and redeemed at 18:00:05 moves nothing. When the daily cleanup deletes the session, Then the seat link is gone and the saved plan remains.
- **AT28** (R32, R37) Given an unused save code older than 10 minutes and an unused move code older than 60 seconds, When the daily cleanup runs, Then both are deleted; Given used codes, Then they no longer exist; Given a session deleted with unused codes and moved markers, Then the codes and markers are gone with it. Given a live session with a 6-day-old moved marker, When the daily cleanup runs, Then the marker remains. Given save-tap and Show matches rate-limit records 59 minutes and 61 minutes old, When the daily cleanup runs, Then the 61-minute ones are deleted and the 59-minute ones remain.

**Deletion and retention**
- **AT29** (R31, R33) Given a holder with 3 saved plans (2 live, 1 ended) who is also an active participant, When they delete their account, Then all 3 saved plans and snapshots, and the account's Show matches rate-limit records, are gone in the same operation, the sessions, seats and swipes are unchanged, and they can still continue on their device. Given deletion fails, Then the saved plans and account remain (accounts AT38).
- **AT30** (R31) Given a saved plan whose session was deleted 60 days ago, When the daily cleanup runs, Then the saved plan and snapshot are unchanged and still show in Past.
- **AT31** (R28) Given a saved places plan after its session is deleted, When the account-owned records are inspected, Then they hold only the user ID, saved time, occasion, day, time window, group size and the matches (catalogue IDs, and place IDs each with our place kind), and no area text, place name, Google content other than place IDs, count, near-miss, swipe, pick, free text, session code or other participant's ID.

**Privacy, abuse and failure**
- **AT32** (R10, R29, R34) Given a pair where one participant saved the plan and one didn't, When each views every session screen, poll and swipe reply before and after the save, after a move, and at the last finisher's swipe that records the snapshot, Then the other participant's responses are identical, and the saver's differ only by their own hand-off into the account area and, after a move, the moved screen on the browser the seat left.
- **AT33** (R14) Given a live group of 5 with 3 finished, Then the row shows no count, names, matches or near-misses; Given results with 2 matches, Then the live row still shows only "Results are in".
- **AT34** (R16, R20) Given a holder with saved places plans, When My Plans loads, Then no Google Places, Place Details, photo or OpenAI request is made; When they tap Show matches on one ended plan, Then only Place Details requests for that plan's place IDs are made, with no photo or hours fields, and nothing from them is stored or logged.
- **AT35** (R35, R36) Given production analytics, When the holder opens My Plans, saves, moves and removes plans, Then only the page view `/account/plans` (and the masked `/s/[code]` page view) is sent, with no query, fragment, code or custom event; the page response is `private, no-store`; hovering the landing link or the nav makes no request to `/account/plans`; server logs carry only the fixed event names with no code, seat, account ID or place ID.
- **AT36** (R5, R23) Given a save and a move in progress, When the URLs visited (history, Vercel request logs) are inspected, Then no save code, move code or seat secret appears in any URL, and no session code appears in any account-area URL.
- **AT37** (R36) Given the database is unreachable, When the holder opens My Plans, Then "We couldn't load your plans. Try again." (proposed copy) shows with no data and `my_plans_load_failed` is logged; When a save fails, Then nothing is saved, the generic failure shows and `my_plans_save_failed` is logged; When a move fails, Then the seat stays on its old browser, My Plans shows "That didn't work. Try again." (proposed copy) and `my_plans_move_failed` is logged; When recording a snapshot fails, Then the last finisher's response is unchanged and `my_plans_snapshot_failed` is logged.
- **AT38** (R22, R26) Given the holder's seat on phone A at card 3 of 5 with 2 swipes saved, When the seat moves to laptop B and phone A then swipes card 3, Then that swipe is refused and not saved, no live match is computed for it, phone A shows the moved screen, the 2 saved swipes remain, and laptop B shows card 3.
- **AT39** (R16, R28, R36) Given Google Place Details fails for one place in Show matches (or its place ID no longer resolves), Then that row shows the results row's couldn't-load state (our stored kind's label and art, "Couldn't load details.", and an "Open in Google Maps" link to that place ID) plus a "Try again" button, the others show normally, and `my_plans_matches_failed` is logged with no place ID. When Try again is tapped and Google answers, Then only that row refetches and shows the place.
- **AT40** (R22) Given a group of 4 with 3 joined and 1 finished, When a seat moves, Then every participant's joined and finished counts and views are unchanged, and the group still has 1 open seat.

**Moved screen (old browser)**
- **AT41** (R26, R37) Given a seat moved from phone A in a group of 4 with 3 joined, When phone A submits a crafted join request, Then it is refused, no participant is created, the group still has 1 open seat, and phone A sees the moved screen. Given phone A's moved screen, Then it contains the occasion and the moved line only: no join button, share controls, Save button, summary line, area, day, time, status, count, results, place card, and no word "account", "sign in" or "My Plans".
- **AT42** (R37) Given a browser with no participant cookie, and a browser with a cookie matching no current or replaced secret of the session, When each opens the link while seats are open and when full, Then they see the join and full screens byte-identical to today, with no moved line.
- **AT43** (R26) Given phone A on the done screen (polling), on the places waiting screen, and on "getting your cards ready" when its seat moves, Then its next poll returns the moved screen and polling stops. Given phone A on picks, When it submits picks after the move, Then they are refused, not saved, and the moved screen shows. Given phone A requests a card or photo of the session after the move, Then it is refused as for a visitor.
- **AT44** (R26, R37) Given a seat moved from phone A, When the session expires, Then phone A sees the expired screen; When the session is deleted, Then phone A sees the not-found screen.
- **AT45** (R37) Given a seat moved from phone A to laptop B and then back to phone A, Then phone A (with a fresh secret) sees the seat as today and laptop B sees the moved screen. Given a seat moved A to B to C, Then both A and B see the moved screen and C holds the seat.
- **AT46** (R26, R34, R37) Given the source, When scanned, Then the moved marker is read and written only in session code, `resolveView` returns `moved` only for a cookie that matches a replaced secret of that session and no current secret, and the moved screen imports nothing from account modules.

**Planning amendments (D15–D17)**
- **AT47** (R14, R15) Given a saved plan whose session was created before the setup questions (no occasion) with group size 2, Then its live row shows "A plan · 2 people" in place of a summary line, and so does its ended row after the session is deleted.
- **AT48** (R3) Given a signed-out person on `/account/plans`, When they sign in with a password, Then they land on My Plans; Given the same with Google (manual check on production), Then the same. Given a sign-in started on `/account`, Then it still lands on `/account`.
- **AT49** (R3) Given a signed-out person on `/account` or `/account/plans`, Then the sign-in screen's subtitle reads "Optional. Save things for next time. We keep your email and name, and a plan only when you save it." and the old "never link them to your sessions" text appears nowhere in the app.
- **AT50** (R24, R35) Given every request My Plans makes or redirects to (save, Open here, move redirect, Show matches, Remove), When their URLs are inspected, Then the only query parameter from My Plans in any URL is `seat=own` on the session link, and no URL carries a save code, move code, seat secret, account ID or setup answer.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1  | AT4 |
| R2  | AT4 |
| R3  | AT14, AT48, AT49 |
| R4  | AT1, AT2, AT15 |
| R5  | AT16, AT17, AT21, AT22, AT36 |
| R6  | AT1, AT2 |
| R7  | AT3, AT21 |
| R8  | AT18 |
| R9  | AT23 |
| R10 | AT32 |
| R11 | AT17 |
| R12 | AT1, AT14 |
| R13 | AT5, AT27 |
| R14 | AT1, AT2, AT6, AT33, AT47 |
| R15 | AT12, AT27, AT47 |
| R16 | AT12, AT26, AT34, AT39 |
| R17 | AT9 |
| R18 | AT10 |
| R19 | AT11 |
| R20 | AT34 |
| R21 | AT7, AT8, AT27 |
| R22 | AT8, AT16, AT38, AT40 |
| R23 | AT19, AT24, AT36 |
| R24 | AT20, AT50 |
| R25 | AT25 |
| R26 | AT8, AT38, AT41, AT43, AT44, AT45, AT46 |
| R27 | AT19, AT24 |
| R28 | AT31, AT39 |
| R29 | AT13, AT32 |
| R30 | AT12, AT27 |
| R31 | AT29, AT30 |
| R32 | AT28 |
| R33 | AT29 |
| R34 | AT16, AT32, AT46 |
| R35 | AT35, AT50 |
| R36 | AT35, AT37, AT39 |
| R37 | AT20, AT28, AT41, AT42, AT44, AT45, AT46 |

## Proposed copy
- Session screens, button (secondary): "Save to My Plans". It never says "account" or "sign in".
- Landing link: "My Plans".
- My Plans title: "My Plans". Sections: "Upcoming", "Past".
- Signed out on My Plans: "Sign in to see plans you've saved." From a save: "Sign in to save this plan."
- Account sign-in subtitle (on `/account` and `/account/plans`; D16): "Optional. Save things for next time. We keep your email and name, and a plan only when you save it." Replaces "…nothing else, and never link them to your sessions."
- Title for a plan from before the setup questions (no summary line): "A plan · N people" (N is the group size).
- Notices: "Saved to My Plans." / "Already in My Plans." / "That save didn't go through. Go back to the plan and tap Save again." / "Removed from My Plans. The plan itself isn't affected." / "Too many tries. Try again in a while." / "We couldn't load your plans. Try again." / "That didn't work. Try again."
- Live row status: "Your turn" / "Waiting for the others" / "Results are in".
- Live row buttons: "Open", "Invite", "Remove".
- Open confirmation: "Open this plan here? If it's open on another phone or browser, it moves here and stops working there." Buttons: "Open here", "Cancel".
- On the session link, when the browser already has a different seat: "This browser already has its own place in this plan."
- Moved screen (session link, old browser only): the occasion as on the join screen, then "This plan is now open on another phone or browser." Link: "Start a plan". No other text or button.
- Ended row: "Show matches" / "No matches this time." / "This plan ended before everyone finished." Button: "Remove".
- Remove confirmation (ended rows only): "Remove this plan? You can't get it back." Buttons: "Remove", "Cancel".
- Empty state: "No saved plans yet. Tap Save to My Plans in any plan you're in." Link: "Start a plan".
- Privacy line on My Plans (consent): "Only you can see this list. Nobody in a plan can tell you saved it. After a plan ends, we keep its day, time and matches here until you remove it or delete your account."

## Assumptions
- **A4:** "Today" is the holder's device date, matching the Which day? step (planner R28). A live plan with no stored day counts as Upcoming until its session ends.
- **A6:** A seat can be saved to at most one account, and the first account wins (R8). On a shared device that is whoever saved first.
- **A7:** Remove on a live plan has no confirmation and no undo, since Save restores it. Remove on an ended plan asks first, since it can't be restored.
- **A13:** Show matches shows no photos (the photo route only serves a session's participants, and the session is gone) and is capped at 20 Google requests per account per hour (R16).
- **A14:** A move code lasts 60 seconds, since the hand-off from My Plans to the session link is one immediate redirect with no sign-in step in between (unlike the save code's 10 minutes).

## Open questions
None.

## History
- 2026-11-26 draft written (GitHub issue #18).
- 2026-11-27 revised with the user's answers (D1–D7): Past keeps an account-owned snapshot kept until removed (new principle 1 and 5 exception wording); "Open here" moves the seat with a one-time move code; save code, invite, roles, owner access and location confirmed as drafted. Requirements and acceptance tests renumbered (R1–R36, AT1–AT40). Old assumptions A1, A2, A3, A5 and A8 became decisions; new assumptions A9–A14; new open questions 1–5.
- 2026-11-27 revised with the user's second-round answers (D8–D12): Open always confirms on My Plans (D8); the old browser sees a new moved screen instead of the visitor view, amending D4 (D9; R26 rewritten, new R37 for moved markers); owner moving password testers' seats accepted for beta (D10); matches recorded when results are final (D11); a shared browser keeps its own seat (D12). Assumptions A9–A11 became decisions; new assumptions A15–A16; new acceptance tests AT41–AT46; AT7, AT8, AT20, AT28, AT32, AT38 updated; principle 1, 4, 5 and 6 review and exception wording updated. Open questions 1–5 answered; new open questions 1–2.
- 2026-11-27 open questions answered: the old browser can't join again (D13) and the moved screen lasts until the session is deleted (D14). Assumptions A15–A16 became decisions. No open questions remain.
- 2026-11-27 approved by the user.
- 2026-11-27 amended after planning, still approved (user decisions D15–D17): our own place kind is kept beside each saved place ID so an unloadable past place keeps its label, art and Google Maps link (D15; R16, R28, data table, privacy review and exception text); the account sign-in subtitle changes (D16; R3, copy, accounts amendment); a plain sign-in from My Plans returns to My Plans (D17; R3). Gaps from the senior developer fixed: rate-limit records `plan_handoff_taps` and `plan_match_requests` added to the data table, R32 and the retention exception (hourly purge, user-keyed ones go with account deletion); R16 spells out the ended row's couldn't-load state plus "Try again"; R14 titles pre-setup sessions "A plan · N people"; R24 allows the non-secret `?seat=own` query parameter as the only My Plans value ever in a URL. AT20, AT28, AT29, AT31, AT39 updated; new AT47–AT50.
- 2026-11-28 built on `feat/my-plans` and sent for review.
