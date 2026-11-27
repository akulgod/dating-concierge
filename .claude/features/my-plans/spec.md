# My Plans: saved upcoming and past plans, with invites

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: my-plans
Build order: owner's build order 6 of 10 (GitHub issue #18)
Depends on: accounts (identity, account area, deletion R30/R33), bottom-nav (Plans tab, `AppShell`), plan-setup (occasion, group size, time window, summary line, share link and nudge), planner (stored day `plan_day`, used to split Upcoming from Past), async-swipe and plan-setup PR 2 (per-participant view rules, groups of 1 to 6). Issue #8 (group step: saved friend/group profiles) is **not built**; this slice's "invite" is today's share link (Assumption A3, open question 3).

## Summary
A signed-in account holder can save a plan they are in (as creator or guest) to **My Plans**, a list in the account area reached from the Plans tab's landing page. The list has two sections, **Upcoming** and **Past**, split by the plan's chosen day. Each row shows the plan's summary line, area and status, and opens the plan; an upcoming plan with open seats offers the existing share link as its invite.

This is the first spec to link an account to a session. The link is one record (account, seat), created only by an explicit "Save to My Plans" tap, and it lives no longer than the session itself: in this draft, a past plan disappears when its session is deleted (open question 1). Session screens still never read the sign-in.

The request is really three features. This slice is the first one (save, list, open, share link). Long-lived past plans and invites through saved friend profiles (#8) are under *Later*.

## Problem & users
- **Creator:** creates a plan, shares the link, and today has to keep the link somewhere (a chat, browser history) to find the plan again. Nothing lists the plans they started.
- **Guest:** joins from a link in a chat; the only way back is that link, on that browser.
- **Account holder:** has an account (accounts, My interests) that holds nothing about plans, so the Plans tab only creates new ones.
- **Visitor:** not a user of this feature. A visitor's join, full, expired and not-found screens must not change (principle 4).

What goes wrong today: plans are reachable only through the link, and the account deliberately knows nothing about them (accounts R3: "no session, participant, pick, swipe, pool or result record may reference an account"). This spec is the "later spec that explicitly justifies" a link (principle 1, accounts exception), so it must say exactly what is linked, who sees it and how it is deleted.

## Scope
**In scope**
- A "Save to My Plans" button on four session screens (share, done, places waiting, results), the same for every participant, signed in or not.
- A one-time, 10-minute save hand-off from the session page to the account area, including signing in first when signed out.
- The My Plans screen in the account area: Upcoming and Past sections, a row per saved plan (summary line, area, status), Open, Invite (share link) and Remove.
- A static "My Plans" link on the landing page; the Plans tab is current on both the landing page and My Plans.
- Deletion of the link with the session, on Remove, and on account deletion.

**Out of scope** (this feature)
- Saving automatically at create or join (Assumption A1, open question 2).
- Any copy of plan content into the account (no snapshot of occasion, area, day, matches or results), and any change to session retention (Assumption A2, open question 1).
- Showing results, matches, "Your plan" or place details inside the account area; My Plans makes no Google or OpenAI request.
- Invites to saved friends or groups, contact lists, invite by email or phone, notifications or reminders (#8, and "no email sent by the app").
- Moving a seat to another device ("open here"), or joining a second seat from another device (open question 4).
- Editing a plan, renaming it, or choosing a new day.
- Counts of people, names, or who has finished in the list.
- Sign-in on any session screen; account status on any session screen.

**Later**
- Long-lived past plans: an account-owned minimal plan record kept beyond the session (open question 1, option b), with its own retention exception and Google caching review.
- Invites through saved friend or group profiles (#8), once that group step exists.
- Opening a saved plan on another device by moving the seat there.
- Viewing results and "Your plan" from My Plans without opening the session link.
- A Plans hub screen (Create new plan / My Plans) if the landing link proves too hidden.

## User stories
- As a creator with an account, I want to save the plan I just created so that I can find its link again and send it to more people later.
- As a guest with an account, I want to save a plan I joined so that I can come back to it without searching the chat.
- As an account holder, I want to see which plans are coming up and which already happened so that I know what's next.
- As a participant without an account, I want the session to work exactly as today, with a Save button I can ignore.
- As someone in a plan, I want nobody else in it to learn whether I saved it or have an account.

## Requirements
**Where it lives**
- **R1** The system must show My Plans as a screen in the account area at `/account/plans`, with the bottom nav, and with the "Plans" tab marked current (amends bottom-nav R5, which marks Plans current only on `/`).
- **R2** The landing page must show one static "My Plans" link (proposed copy) below the Start button, identical for everyone whatever their sign-in state. The landing page must stay static: it never reads the sign-in or any cookie (bottom-nav R7, accounts A1).
- **R3** A signed-out person opening My Plans must see the existing account sign-in screen with one extra line explaining My Plans (proposed copy). No plan, count or hint of saved plans is shown before sign-in.

**Saving a plan**
- **R4** A "Save to My Plans" button (proposed copy) must appear for every participant on the share, done (waiting), places waiting and results screens, in every group size including solo. It must look identical whether or not the person is signed in or has an account. It must not appear on the join, picks, "getting your cards ready", swipe, full, expired or not-found screens, nor for a visitor.
- **R5** Session screens, session actions and session routes must still never read the sign-in, and the sign-in cookies must still never be sent to session paths. Tapping Save must hand proof of the caller's seat to the account area as a one-time save code that:
  - works once;
  - expires 10 minutes after the tap;
  - is never put in a URL, page title, log, analytics event or share text;
  - identifies only the seat, never the device or the person.
- **R6** When the person is signed in, a valid save code must save the plan and open My Plans with the notice "Saved to My Plans." (proposed copy).
- **R7** When the person is signed out, the account area must show the sign-in screen with "Sign in to save this plan." (proposed copy). If they sign in (Google or password) within the save code's 10 minutes, the plan must be saved and My Plans opened with the same notice. If the code has expired or was already used, My Plans opens with "That save didn't go through. Go back to the plan and tap Save again." (proposed copy) and nothing is saved.
- **R8** A seat can be saved to at most one account. Saving a seat that is already in this account's My Plans must change nothing and show "Already in My Plans." (proposed copy). Saving a seat already saved to a different account must save nothing and show the generic failure copy of R7, never revealing that another account exists.
- **R9** At most 10 save taps per seat per hour must create a save code; beyond that, the session screen shows "Too many tries. Try again in a while." (proposed copy) and nothing is created.
- **R10** Saving must change nothing that any other participant sees, and nothing the saver sees on the session screens (the Save button stays; tapping it again leads to "Already in My Plans."). No session screen, response, poll or count may differ depending on whether anyone has saved the plan.
- **R11** A save code for a session that has expired by the time it is used must save nothing and show the generic failure copy of R7.

**The list**
- **R12** My Plans must list the signed-in holder's saved plans whose session has not expired, and nothing else. Saved plans of other accounts are never shown.
- **R13** A plan is **Past** when it has a stored day earlier than the holder's device date; every other plan (a stored day of today or later, or no stored day) is **Upcoming** (Assumption A4). Upcoming is ordered by day, earliest first, plans with no day last, then newest saved first. Past is ordered by day, most recent first. An empty section is not shown.
- **R14** Each row must show exactly:
  - the plan's summary line as the session screens show it (occasion, group size, day, time; plan-setup R8, planner R32);
  - the area text, when the session has one;
  - one status: "Your turn" (the holder still has picks or swiping to do in the current round), "Waiting for the others" (the holder is done and not everyone has finished), or "Results are in" (everyone has finished). Proposed copy.

  The status must be what the session itself would tell that seat at that moment. No row shows counts, names, matches, near-misses, swipes, picks, free text, place details or photos.
- **R15** Each row must have an "Open" link to the session's link. Proposed helper copy: "Opens on the phone or browser you used for this plan." Opening it on that device shows the view the session shows that seat today; on any other device it behaves exactly like any visitor opening the link (Assumption A5, open question 4).
- **R16** An Upcoming row whose session has open seats (fewer joined than the group size) must offer "Invite": the session's existing share controls (copy link, and share where the device supports it), with the same share text as the session's own share screen. No Invite is shown on Past rows, full sessions or solo sessions.
- **R17** Each row must have "Remove" (proposed copy). One tap removes the plan from My Plans immediately and shows "Removed from My Plans. The plan itself isn't affected." (proposed copy). The session, the seat and everyone's swipes are unchanged. A removed plan can be saved again from the session.
- **R18** With no saved plans, My Plans must show an empty state (proposed copy) and a link to create a plan (`/`).
- **R19** Loading My Plans must make no Google Places and no OpenAI request, and fetch no place details or photos.

**Retention and deletion**
- **R20** The only new stored data is the link between one account and one seat, with the time it was saved, and the short-lived save codes. Nothing from the plan (occasion, area, day, time, matches, results, place IDs) is copied into the account; every row is read live from the session.
- **R21** A saved plan link must be deleted at the earliest of:
  - Remove (R17);
  - account deletion, in the same operation as the rest of the account (accounts R30, R33);
  - the session's deletion by the daily cleanup.

  A plan whose session has expired but isn't yet deleted is hidden from My Plans (R12).
- **R22** A save code must be deleted when used, and every unused one must be deleted with its session or by the daily cleanup once older than 10 minutes, whichever is first.
- **R23** Deleting an account must not change the session, the seat, or anyone's swipes, results or ability to continue on their device (accounts AT39).

**Privacy and separation**
- **R24** Nothing about an account (ID, email, name, sign-in state, whether a plan was saved) may appear on any session screen or response, or be sent to OpenAI, Google Places or analytics.
- **R25** The My Plans screen must not be cached anywhere (private, no store), must not be prefetched from the nav or the landing link, and must reach analytics only as the page view `/account/plans` with no query string, fragment, session code or custom event. Session links shown on My Plans are never sent to analytics.
- **R26** The only new log events are fixed names for a failed save and a failed list load (e.g. `my_plans_save_failed`, `my_plans_load_failed`), with no session code, seat, account ID or text.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Saved-plan link: account (auth user ID) ↔ seat (participant), saved time | Explicit "Save to My Plans" tap, completed in the account area | The holder on My Plans; server; owner in the database | Until Remove, account deletion, or session deletion by the daily cleanup, whichever is first (R21). At most 7 days plus up to 2 days of cleanup lag |
| Save code (random, stored hashed; tied to the seat only) | Tap on Save | Server only | Used once; deleted on use, with the session, or by cleanup after 10 minutes (R22) |
| Shown on a row, read live, not copied: occasion, group size, day, time window, area text, status, session link | Existing session data | Only the holder, and only for seats saved to their account | As today: deleted with the session |
| Device date (to split Upcoming and Past) | Holder's browser | Holder's browser only | Not stored |

Not collected or stored: names, contacts, invitees, email or phone of anyone invited, swipes or results copied into the account, Google place content, location beyond the existing area text.

## Privacy & safety review
1. **No personal data:** changes, needs a new exception. This is the first link between an account (which carries email and name) and a session (which carries the area, day and time). It ties a known person to where and when they plan to be, for up to about 9 days. It is justified by an explicit tap only (R4–R7), it copies nothing (R20), and it is visible only to the holder (R12). Proposed CLAUDE.md exception text, to add once approved:
   > Exception (my-plans): a signed-in holder can save a seat they hold to My Plans by tapping "Save to My Plans". That stores only the link (auth user ID, participant ID, saved time), never a copy of the plan. My Plans shows the plan's summary line, area and status, read live, only to that holder. The link is deleted on Remove, with the account, or with the session. Session code still never reads the sign-in; the seat reaches the account area as a one-time save code (10 minutes, never in a URL).
   - Amends accounts R2 ("never … offer"): session screens now offer saving, which needs an account. They still never require or prompt sign-in, and never say "account" or "sign in" (R4; the existing scan stays).
   - Amends accounts R3 ("no session … record may reference an account"): one new record does, and only it.
   - **Owner access (accounts D18):** the owner knows every password tester's password and can sign in as them, so the owner can see a password tester's My Plans (area, day, time). The owner can already read the link in the database. Flagged as open question 6 and for the before-leaving-beta review.
2. **Nobody sees anyone else's individual swipes:** complies. Rows carry no matches, likes or counts (R14); status is the seat's own.
3. **Results only after everyone finishes:** complies. The status is exactly what the session would tell that seat (R14): "Waiting for the others" is what the done screen already says, and "Results are in" appears only once everyone has finished. No group counts in the list.
4. **Unguessable links; exact group size; visitor sees only the occasion:** complies. Saving needs a seat (R5); having the link isn't enough, so a visitor can't use My Plans to see a plan. Invite shares the existing link only while seats are open (R16). Opening the link on another device behaves like any visitor (R15). That device could take a free seat; see Assumption A5 and open question 4.
5. **Short retention:** complies in this draft. Nothing outlives the session (R21): a "Past" plan lasts only until its session is deleted (open question 1). The accounts exception ("kept until the holder deletes it") is narrowed here: the link also goes with the session. Account deletion covers the link in the same operation (accounts R33). Google caching: nothing from Google is stored or copied (R20); the list shows the session's existing `area_text`, already covered by area-autocomplete D1, and makes no Places call (R19).
6. **Server-only data access:** complies. The list and the save run on our server. The account area now reads session data (summary, status) for seats linked to the holder; session code still never imports account code (R5, existing separation scan). The proxy must cover `/account/plans` and the save step by name, never `/account/:path*`.
7. **Analytics:** complies. Page view `/account/plans` only, no codes, no custom events (R25).

Abuse scenarios considered:
- **Controlling partner or someone with access to the account or device** sees where and when the person is going (area, day, time) for every saved plan. Mitigations: saving is opt-in per plan (R4), Remove (R17), short life (R21), no names or other participants shown (R14). Residual risk: accepted only if the user agrees (open question 1 shapes how long this lasts).
- **Stalking / locating someone:** another participant can't learn whether someone saved the plan or has an account (R10, R24), so My Plans gives no new way to identify a participant. Only the holder sees their own rows.
- **Using a forwarded link to see a plan:** a visitor with the link has no seat, so they can't save it (R5) and My Plans never shows it.
- **Stealing a seat into another account:** a save code is tied to the seat, works once and expires in 10 minutes (R5). A seat already saved by one account can't be saved by another (R8), and the failure doesn't say why.
- **Shared device, two accounts:** the seat cookie belongs to the device. The first account to save keeps it (R8). Assumption A6.
- **Retaliation after rejection or a report:** nothing about saves or accounts is visible in the session, so nobody can tell who saved or who left; rows show no one's choices.
- **Harassment through invites:** Invite only shares the link the participant already has; no contact data is stored and the app sends nothing (R16).
- **Catfishing / fake profiles:** no profile is shown to anyone; not applicable.
- **Spamming saves:** 10 save taps per seat per hour (R9).

## Acceptance tests
**Happy paths**
- **AT1** (R4, R6, R12, R14) Given a creator signed in to an account on this browser who has just created a pair plan "Dinner and a bit", Tue 1 Dec, 7 PM – 10 PM, around "Shoreditch", When they tap "Save to My Plans" on the share screen, Then My Plans opens with "Saved to My Plans." and an Upcoming row shows that summary line, "Shoreditch" and "Your turn".
- **AT2** (R4, R6, R14) Given a guest signed in on their browser who has finished swiping in a group of 4 where others haven't, When they tap Save on the done screen, Then My Plans shows the plan under Upcoming with "Waiting for the others" and no count of people.
- **AT3** (R7) Given a signed-out participant on the results screen, When they tap Save, sign in with a password within 10 minutes, Then the plan is saved and My Plans shows it with "Saved to My Plans." Given the same with Google sign-in (a manual check on production), Then the same.
- **AT4** (R2, R1) Given anyone on `/`, Then one "My Plans" link shows below Start, and the landing page is byte-identical signed in and signed out. When they tap it, Then `/account/plans` opens with the "Plans" tab current.
- **AT5** (R13) Given a holder whose device date is Thu 3 Dec with saved plans for Wed 2 Dec, Thu 3 Dec, Sat 5 Dec and one with no day, Then Upcoming lists Thu 3 Dec, Sat 5 Dec, then the no-day plan, and Past lists Wed 2 Dec. When the device date becomes Fri 4 Dec, Then Thu 3 Dec moves to Past.
- **AT6** (R14) Given a saved pair plan, When both have finished, Then the row shows "Results are in"; Given zero matches and the swap round started, Then the holder's row shows "Your turn" again while they have round-2 cards.
- **AT7** (R15) Given a saved plan, When the holder taps Open on the browser they used, Then the session shows the same view it shows that seat today.
- **AT8** (R16) Given a saved Upcoming plan of 4 with 2 joined, Then the row offers Invite, and the copied link and share text equal those of the session's share screen. Given the session fills up, Then Invite is gone on the next load. Given a solo plan, a full pair or a Past plan, Then there is no Invite.
- **AT9** (R17) Given a saved plan, When the holder taps Remove, Then it leaves the list with "Removed from My Plans. The plan itself isn't affected.", the session and every participant's view are unchanged, and tapping Save on the session again saves it anew.
- **AT10** (R18) Given a holder with no saved plans (or only expired ones), Then My Plans shows the empty state and a link to `/`.

**Access control**
- **AT11** (R3, R12) Given a signed-out person, When they open `/account/plans`, Then they see the sign-in screen with the My Plans line and no plan data. Given holder A signed in, Then holder B's saved plans never appear, by any request.
- **AT12** (R4) Given a visitor on the join screen, and a participant on picks, "getting your cards ready", swipe (rounds 1 and 2), full, expired and not-found screens, Then no Save button shows.
- **AT13** (R5, R24) Given the source, When scanned, Then session code imports nothing from the sign-in modules, reads no account cookie and never contains "account" or "sign in" on session screens (existing scans still pass), and no sign-in cookie has a path covering `/s`.
- **AT14** (R5, R11) Given someone who has only the session link (no seat cookie), When they try to start a save (crafted request to the save action or step), Then no save code is created and nothing is saved.
- **AT15** (R8) Given a seat saved to account A, When account B (same browser, later) completes a save for that seat, Then nothing is saved and B sees the generic failure, with no mention of another account. Given A saves again, Then "Already in My Plans." and still one row.

**Limits and boundaries**
- **AT16** (R5, R7) Given a save code created at 12:00:00, When it is used signed in at 12:09:59, Then the plan is saved; When a second code from 12:00:00 is used at 12:10:01, Then nothing is saved and the generic failure shows.
- **AT17** (R5) Given a used save code, When it is presented again (replayed request), Then nothing changes and the generic failure shows.
- **AT18** (R9) Given a seat, When Save is tapped 10 times within an hour, Then 10 codes are created; When tapped an 11th time inside that hour, Then "Too many tries. Try again in a while." shows and no code is created; When tapped after the hour, Then it works.
- **AT19** (R12, R21) Given a saved plan whose session expires at 18:00, When My Plans loads at 17:59, Then the row shows; at 18:00, Then it's hidden; When the daily cleanup deletes the session, Then the link is deleted with it.
- **AT20** (R22) Given an unused save code older than 10 minutes, When the daily cleanup runs, Then it is deleted; Given a used code, Then it no longer exists.

**Deletion**
- **AT21** (R21, R23) Given a holder with 3 saved plans who is also an active participant, When they delete their account, Then all 3 links are gone in the same operation, the sessions, seats and swipes are unchanged, and they can still continue on their device. Given deletion fails, Then the links and account remain (accounts AT38).
- **AT22** (R20) Given a saved plan, When the session is deleted, Then no row in any account-owned table holds its occasion, area, day, time, place IDs or matches.

**Privacy, abuse and failure**
- **AT23** (R10, R24) Given a pair where one participant saved the plan and one didn't, When each views every session screen, poll and swipe reply before and after the save, Then responses are identical except for the saver's own redirect into the account area.
- **AT24** (R14) Given a group of 5 with 3 finished, Then the row shows no count, no names, no matches and no near-misses; Given results with 2 matches, Then the row still shows only "Results are in".
- **AT25** (R19) Given a holder with saved places sessions, When My Plans loads, Then no Google Places, Place Details, photo or OpenAI request is made.
- **AT26** (R25, R26) Given production analytics, When the holder opens My Plans, saves and removes plans, Then only the page view `/account/plans` is sent, with no query, fragment, code or custom event; the page response is `private, no-store`; hovering the landing link or the nav makes no request to `/account/plans`; server logs carry only the fixed event names with no code, seat or account ID.
- **AT27** (R5) Given a save in progress, When the URLs visited (history, Vercel request logs) are inspected, Then no save code or session code appears in any account-area URL.
- **AT28** (R26) Given the database is unreachable, When the holder opens My Plans, Then a generic "We couldn't load your plans. Try again." (proposed copy) shows with no data and `my_plans_load_failed` is logged; When a save fails, Then nothing is saved, the generic failure shows and `my_plans_save_failed` is logged.
- **AT29** (R15) Given a holder opens Open on a second browser of a pair plan that's full, Then they see today's full screen; of a group with free seats, Then they see today's join screen (behaving as any visitor).

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1  | AT4 |
| R2  | AT4 |
| R3  | AT11 |
| R4  | AT1, AT2, AT12 |
| R5  | AT13, AT14, AT16, AT17, AT27 |
| R6  | AT1, AT2 |
| R7  | AT3, AT16 |
| R8  | AT15 |
| R9  | AT18 |
| R10 | AT23 |
| R11 | AT14 |
| R12 | AT1, AT11, AT19 |
| R13 | AT5 |
| R14 | AT1, AT2, AT6, AT24 |
| R15 | AT7, AT29 |
| R16 | AT8 |
| R17 | AT9 |
| R18 | AT10 |
| R19 | AT25 |
| R20 | AT22 |
| R21 | AT19, AT21 |
| R22 | AT20 |
| R23 | AT21 |
| R24 | AT13, AT23 |
| R25 | AT26 |
| R26 | AT26, AT28 |

## Proposed copy
- Session screens, button (secondary): "Save to My Plans". It never says "account" or "sign in".
- Landing link: "My Plans".
- My Plans title: "My Plans". Sections: "Upcoming", "Past".
- Signed out on My Plans: "Sign in to see plans you've saved." From a save: "Sign in to save this plan."
- Notices: "Saved to My Plans." / "Already in My Plans." / "That save didn't go through. Go back to the plan and tap Save again." / "Removed from My Plans. The plan itself isn't affected." / "Too many tries. Try again in a while." / "We couldn't load your plans. Try again."
- Row status: "Your turn" / "Waiting for the others" / "Results are in".
- Row helper under Open: "Opens on the phone or browser you used for this plan."
- Row buttons: "Open", "Invite", "Remove".
- Empty state: "No saved plans yet. Tap Save to My Plans in any plan you're in." Link: "Start a plan".
- Privacy line on My Plans (consent): "Only you can see this list. Nobody in a plan can tell you saved it. Plans disappear about a week after they're created."

## Assumptions
- **A1:** Saving is an explicit tap, never automatic. Automatic saving at create would need the sign-in on the landing page and in `createSession`, which breaks the accounts separation (accounts A2, R3). Open question 2.
- **A2:** No plan content is copied into the account and session retention doesn't change, so a Past plan lives only until its session is deleted. Open question 1.
- **A3:** "Invite" means today's share link only. Issue #8's group step isn't built. Open question 3.
- **A4:** "Today" is the holder's device date, matching the Which day? step (planner R28). A plan with no stored day ("Not sure yet", or no time window) counts as Upcoming.
- **A5:** Open goes to the session link and works on the device where the seat lives. On another device the link behaves as for any visitor, which in a group with free seats lets the holder take a second seat. Accepted for this slice, with helper copy. Open question 4.
- **A6:** A seat can be saved to at most one account, and the first account wins (R8). On a shared device that is whoever saved first.
- **A7:** Remove has no confirmation and no undo, since it deletes nothing but the link and Save restores it.
- **A8:** Both creators and guests can save (any seat). Signed-out people see the same button and are asked to sign in only once they're in the account area. Open question 5.

## Open questions
1. **What should "Past" keep, given sessions are deleted about a week after they're created?** This decides whether a new retention exception is needed.
   - (a) **Recommended:** Past shows a plan only while its session still exists. Nothing new is kept, and the link goes with the session. Past plans then last between a few hours and about 6 days after their day. The issue's "look back" is weak, but there's no retention, consent or Google caching change.
   - (b) Keep a minimal snapshot owned by the account until the holder removes it or deletes the account. It would hold occasion, day, time, group size and the matched card references: catalogue IDs and Google place IDs. Place IDs may be stored, but details would be fetched fresh on each view, and area text is Google content we may not cache (ToS 3.2.3(b)). This needs a new principle 5 exception. It also keeps a group's results without the other participants' consent, which belongs on the legal review list.
   - (c) Extend retention for saved sessions (e.g. 30 days). Not recommended: it keeps everyone's swipes, picks and the area longer, for people who never agreed.
   - (d) Drop Past from this slice and show Upcoming only.
2. **How does a plan get into My Plans?**
   - (a) **Recommended:** an explicit "Save to My Plans" button on the share, done, places waiting and results screens, handed to the account area by a one-time 10-minute save code. Session code never reads the sign-in. This amends accounts R2 ("never offer") and R3.
   - (b) Save automatically for a signed-in creator at create. This needs the sign-in cookies on `/` and in `createSession`, which breaks the separation the accounts spec built (A2, R3, the separation scans). Guests would still need (a).
   - (c) Add from My Plans by pasting a link. Rejected: a link doesn't prove a seat, so anyone forwarded a link could see a plan's status (principle 4).
3. **What does "invite people to it" mean in this slice?**
   - (a) **Recommended:** Invite shares the existing session link (copy or share, same text as the share screen), only for Upcoming plans with open seats. No contacts are stored.
   - (b) Leave invites out until #8's group step exists, and show no Invite at all.
   - (c) Build #8's group step first and make My Plans depend on it.
4. **What should Open do on a device that isn't the one the seat lives on?**
   - (a) **Recommended for now:** link to the session as today, with the helper "Opens on the phone or browser you used for this plan." On another device it behaves like any visitor, and in a group with free seats that could let the holder take a second seat.
   - (b) "Open here" moves the seat to this device and signs the old device out of the plan. It works across devices, but adds a new token flow; Later.
   - (c) Show the plan's status and results inside My Plans so no link is needed. This is bigger, and it reads results from the account area; Later.
5. **Who can save a plan?**
   - (a) **Recommended:** any participant (creator or guest) who is or becomes signed in. The button looks the same for everyone.
   - (b) The creator only. This is simpler, but guests can't keep plans they joined.
   - (c) Only people already signed in, with the button hidden otherwise. Not possible without session screens reading the sign-in, so rejected.
6. **Owner access to password testers' plans (accounts D18).** The owner knows every password tester's password, so the owner can see a tester's My Plans (area, day and time).
   - (a) **Recommended:** accept it for beta, tell password testers in person, and add it to the before-leaving-beta review.
   - (b) Hide area and day on My Plans for password accounts.
   - (c) Hold My Plans for password accounts until "Change password" exists.
7. **Where does My Plans live relative to the landing page?**
   - (a) **Recommended:** keep `/` as today plus a static "My Plans" link under Start. The list is at `/account/plans`, with the Plans tab current on both.
   - (b) The Plans tab opens a new hub with "Create new plan" and "My Plans". This adds a tap before every new plan.
   - (c) Show the list on `/` itself. This would need the sign-in on the landing page and breaks its static rule.

## History
- 2026-11-26 draft written (GitHub issue #18).
