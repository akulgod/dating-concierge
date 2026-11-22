# Accounts: sign in, sign out, manage and delete

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: accounts
Build order: new (GitHub issue #7; prerequisite for #14 My interests, and later #6 saved plans, #8 saved profiles, #10 account stats)
Depends on: core-loop (participant cookie model, `db:cleanup` workflow), design-system (tokens, components), plan-setup (landing page with `SetupLauncher`). No dependency on real-places, but shares its D28 launch gate (see *Terms, Privacy and the D28 launch gate*).

## Summary
An optional account that a person creates with a **passkey** (Assumption A1): no name, email, phone or password. A signed-in person can see their account, add or remove passkeys, sign out (here or everywhere) and permanently delete the account. In this slice an account holds nothing else; it is the identity that #14 (My interests) will attach a profile to. Sessions keep working exactly as today with no account, and in this slice **an account is never linked to any session**.

**This changes CLAUDE.md**: the *Roles* section, principle 1 (new exception), principle 5 (new retention exception) and the *Out of scope* line. Principles 2, 3, 4, 6 and 7 are unchanged under the recommended sign-in method; a social sign-in (Google/Apple) would also change principle 6 (Open question 1). Proposed wording is in *Proposed CLAUDE.md changes*.

## Problem & users
- **Visitor (anonymous, on the landing page):** today there is no way to be recognised across sessions. Issue #14 wants a reusable interests profile, which needs a persistent identity that survives the 7-day session expiry.
- **Account holder (new role):** someone who has created an account. Wants to sign in on their devices, see what the app keeps about them, sign out, and delete everything.
- **Creator / Guest:** unchanged. They never need an account, and nobody in a session can tell whether another participant has one.

What goes wrong today: every identity is a per-session cookie that dies with the session after 7 days, so nothing can be saved for later. Issue #7 also notes that once accounts exist, deleting one must remove all of the person's data.

## Scope
**In scope**
- Creating an account with a passkey, signing in with a passkey, signing out on this browser and on all devices.
- An account page: created date, list of passkeys (added / last used), add passkey, remove passkey, delete account.
- Permanent, immediate account deletion; automatic deletion after 12 months without sign-in (Assumption A4).
- An "Account" link on the landing page.
- Limits: challenge expiry, sign-in lifetime, passkeys per account, a site-wide daily sign-up cap.
- CLAUDE.md changes (Roles, principles 1 and 5, out-of-scope line), recorded in the same PR.

**Out of scope** (this feature)
- The interests profile itself (#14), saved plans (#6), saved friend/group profiles (#8), account stats (#10), notifications.
- Linking an account to any session, participant, pick, swipe or result, including "my past sessions" or pre-filling picks.
- Names, display names, avatars, usernames, email, phone, passwords, social sign-in (unless Open question 1 changes this).
- Account recovery when every passkey is lost (Assumption A3).
- Data export / download (Open question 8).
- The Terms of Use and Privacy Policy pages themselves (own spec, see below).
- Admin tools; there is no admin role.

**Later**
- #14 My interests (first consumer of the account). It must decide whether the account cookie is read on session pages and whether any account-to-session link is stored; this spec allows neither.
- Telling the passkey manager a passkey was deleted (WebAuthn Signal API) where browsers support it.
- Recovery codes or a recovery email (Open question 4).
- Data export.

## User stories
- As a visitor, I want to create an account without giving my name or email so that I can save things later without handing over personal data.
- As an account holder, I want to sign in on my phone and laptop so that my saved things follow me.
- As an account holder on a shared device, I want to sign out, here or everywhere, so that the next person can't use my account.
- As an account holder, I want to delete my account and everything in it, permanently, in one step.
- As a guest, I want to join a session without being asked to sign in.

## Requirements

**Entry point and separation from sessions**
- **R1** The landing page must show an "Account" link that opens the account area. The landing page must otherwise look and behave the same whether or not the person has an account or is signed in (Assumption A5).
- **R2** Creating, joining, swiping in and seeing results of a session must never require, offer or prompt for an account. Every session screen behaves identically for a signed-in and a signed-out person.
- **R3** In this feature no session, participant, pick, swipe, pool or result record may reference an account, and the server must not read the account sign-in on any session page or session action.
- **R4** Nobody can learn whether another person has an account: there are no usernames, public pages, profile views or search, and no session screen shows account status.

**Creating an account**
- **R5** A signed-out person can create an account from the account area. Creating an account asks for no text input of any kind (no name, email, phone or password); it consists of creating one passkey on their device.
- **R6** The account must be created only when the passkey registration is verified by the server. A cancelled, timed-out or failed registration must store nothing.
- **R7** The name the system gives the device's passkey manager for the passkey must be the fixed text "Swipe it out" (proposed copy). It must not contain any identifier, date or personal data.
- **R8** The system must not request or store authenticator attestation or the authenticator model (no device make or model).
- **R9** After a successful creation, the person is signed in on that browser and sees the account page.
- **R10** At most 200 accounts can be created site-wide per UTC day. Once 200 are created, further creation attempts that day must fail with the "can't create accounts right now" message (proposed copy); signing in is unaffected. (Assumption A6.)
- **R11** If the browser or device can't create passkeys, the account area must say so (proposed copy) and store nothing. Sessions are unaffected.

**Signing in**
- **R12** A signed-out person can sign in by choosing one of their passkeys for this site; they type no identifier.
- **R13** Every registration and sign-in challenge must be single-use and expire 5 minutes after it was issued. A response to an expired or already-used challenge must fail.
- **R14** Every failed sign-in (unknown passkey, passkey of a deleted account, expired or reused challenge, invalid signature, cancelled prompt) must show one and the same generic message (proposed copy) and must not reveal whether an account or passkey exists.
- **R15** A sign-in lasts exactly 30 days from the moment of sign-in and is then ended; using the app does not extend it (Assumption A7).
- **R16** An account can have at most 20 active sign-ins. A 21st sign-in must end the oldest one.
- **R17** The sign-in must be held only in an httpOnly, Secure (in production), SameSite cookie carrying a random token; the server stores only a hash of that token. The token must never appear in a URL, page content, log or analytics.

**Signing out**
- **R18** A signed-in account holder can sign out of this browser. The sign-in ends on the server at once; presenting the old cookie afterwards must be treated as signed out.
- **R19** A signed-in account holder can sign out of all devices. Every sign-in of the account ends at once, including the current one.

**Managing the account**
- **R20** A signed-in account holder sees an account page showing only: the date the account was created, and the list of their passkeys, each with the date added and the date last used. No device names, locations, IP addresses or browser details are collected or shown.
- **R21** A signed-in account holder can add another passkey (for example for a second device), up to 10 passkeys per account. An 11th must be refused with a message (proposed copy).
- **R22** A signed-in account holder can remove a passkey, except the last remaining one. Removing the last passkey is refused with a message pointing to "Delete account" (proposed copy). A removed passkey can no longer sign in (R14 applies).
- **R23** Adding a passkey, removing a passkey and deleting the account must each require a passkey confirmation completed within the previous 5 minutes, even when already signed in.
- **R24** Account pages must always show current state: they are never cached by the browser, a CDN or the server.

**Deleting the account**
- **R25** A signed-in account holder can delete their account from the account page, after a confirmation screen (proposed copy) and the passkey confirmation of R23.
- **R26** Deletion must permanently remove, in one operation, the account, all its passkeys, all its sign-ins and all data any feature has tied to the account. It must end every sign-in on every device at once. There is no grace period and no undo.
- **R27** After deletion the person sees a confirmation (proposed copy) that tells them the passkey stays in their passkey manager until they remove it, and that it no longer works.
- **R28** After deletion, signing in with a passkey of the deleted account fails as in R14, and no feature can show or restore anything from the deleted account.
- **R29** Any later feature that stores data tied to an account must be included in the deletion of R26 and the inactivity deletion of R30, and its spec must state this. A deletion that can't remove everything must fail as a whole and leave the account intact, with an error message (proposed copy).

**Retention**
- **R30** An account with no successful sign-in for 12 months (365 days) must be deleted as in R26 by the daily cleanup, within 1 day after the 12 months are up (Assumption A4). There is no warning, since we have no way to contact the person.
- **R31** Ended and expired sign-ins and expired challenges must be removed by the daily cleanup within 1 day of ending or expiring.

**Data handling**
- **R32** Account data is read and written only by the server; the browser never talks to Supabase (principle 6). The browser talks only to our server and to the device's own passkey manager.
- **R33** Account identifiers, passkey credential IDs, public keys and sign-in tokens must never be logged, sent to analytics, put in a URL or included in error messages. Logs about accounts use fixed event names only.
- **R34** The system must not send any account data to a third party (OpenAI, Google, Vercel Analytics or anyone else).

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Account ID (random, generated by us) | Generated at creation | Server only; never shown | Until deleted by the holder (R26) or 12 months after last sign-in (R30) |
| Account created date, last sign-in date | Server clock | The holder (created date on the account page); last sign-in used only for R30 | As account |
| Passkey: credential ID, public key, signature counter, date added, date last used | The holder's device at registration / sign-in | Server only; the holder sees dates only | Until the passkey is removed (R22) or the account is deleted |
| Passkey user handle (random bytes, generated by us) and name "Swipe it out" | Generated by us, stored by the holder's passkey manager | The holder, in their passkey manager | In our database: as account. On the device: until the holder removes it (outside our control, R27) |
| Sign-in token hash, sign-in start and end time | Generated at sign-in | Server only | Removed by daily cleanup within 1 day after it ends (R31), or at account deletion |
| Raw sign-in token | Generated at sign-in | Holder's browser only (httpOnly cookie) | Cookie expires after 30 days or is cleared at sign-out / deletion |
| Challenge (random, 5 min) | Generated per attempt | Server only | Expires after 5 min; removed within 1 day (R31) |
| Daily sign-up count | Derived from account creation dates | Server only | No separate record (Assumption A6) |

Not collected: names, email, phone, passwords, IP addresses, user agents, device names, authenticator model, location, any link between account and session.

## Privacy & safety review
1. **No personal data:** changes. Accounts are a new, justified exception (issue #7, needed by #14). The exception is kept as small as possible: a random account ID, passkey public keys and dates, no contact details. Whether pseudonymous identifiers like these count as personal data under data protection law is a legal question (Open question 9); the spec treats them as personal data for deletion and retention purposes. Proposed wording below.
2. **Nobody sees anyone else's individual swipes:** complies. Accounts are not linked to sessions (R3), so an account can't be used to read anyone's swipes or one's own past ones.
3. **Results only after everyone finishes:** complies; no session behaviour changes (R2).
4. **Unguessable links, fixed session size:** complies. No account is needed to join (R2) and accounts don't change capacity. Account pages have no capability URLs.
5. **Short retention:** changes. Accounts outlive the 7-day session expiry by design. New exception: kept until the holder deletes them, or 12 months after the last sign-in. Sign-ins 30 days, challenges 5 minutes. Proposed wording below. Database backups held by Supabase may keep deleted data for the backup period (Open question 9).
6. **Server-only data access:** complies with passkeys (R32): the WebAuthn prompt is handled by the browser and the device's passkey manager, with no third-party call. Note: synced passkeys are stored by the holder's own passkey manager (Apple, Google, a password manager), which is the holder's choice and outside our data flow. Social sign-in would break the "browser never talks to Google" rule (Open question 1).
7. **Cookieless, URL-masked analytics:** complies. Account pages carry no codes or identifiers in the URL, and no custom analytics events are added (R33, R34). The account cookie is first-party and functional, not an analytics cookie. Whether it needs a cookie notice is part of Open question 9.

**Proposed CLAUDE.md changes** (to apply in the build PR, after approval)
- *Roles*, replace "There are no accounts. A participant is …" with:
  > - **Account holder:** someone who has created an optional account with a passkey (accounts spec). An account is never needed to create, join or swipe a session, and in the accounts spec an account is never linked to a session.
  >
  > Sessions need no account. A participant is a random token in an httpOnly cookie, and the database stores only its hash.
- *Principle 1*, add after the existing exceptions:
  > - Exception (accounts): an optional account is a random account ID, the holder's passkeys (credential ID, public key, signature counter, date added, date last used), its created and last-sign-in dates, and its sign-ins (token hash, start, end). No name, email, phone, password, IP address, device name or authenticator model. Account data is never sent to a third party, logged or put in a URL, and never linked to a session unless a later spec explicitly justifies it.
- *Principle 5*, add:
  > - Known exception (accounts): an account and everything tied to it are kept until the holder deletes it (immediate, permanent, everything at once) or until 12 months after its last sign-in, when the daily cleanup deletes it. Sign-ins end after 30 days, challenges after 5 minutes. Any feature that ties data to an account must be covered by both deletions.
- *Out of scope* line: replace "accounts" with "account features beyond sign-in, sign-out, manage and delete (accounts spec)".
- *Stack*: unchanged ("no Supabase Auth") under the recommendation of Open question 1. If the user picks a library dependency (Open question 6), add it there.
- Core-loop R18 ("no account") is superseded for account holders only; add a history line to `core-loop/spec.md`.

**Terms, Privacy and the D28 launch gate**
- Principle 5 already makes Terms of Use and Privacy Policy pages a **launch blocker** for public launch (D28), as their own spec. Accounts add a second reason: storing data beyond 7 days and offering deletion needs to be explained to people in a Privacy Policy.
- Recommendation (Open question 5): accounts fall under the same D28 gate. They may merge and run in production for the owner's personal testers, but must not be announced or shared publicly until the Terms/Privacy spec ships and covers accounts (what is stored, retention, deletion, passkeys, the cookie). This spec does not unblock or replace that spec, and the Terms/Privacy spec must add an accounts section.

Abuse scenarios considered:
- **Shared or borrowed device** (partner, roommate, family): the next person could use a signed-in browser. Mitigations: sign out here and everywhere (R18, R19); adding/removing passkeys and deleting need a fresh device unlock (R23), so an intruder can't add their own passkey for persistent access or delete the account without the device's PIN or biometrics.
- **Controlling partner checking someone's activity:** in this slice the account holds nothing and has no session history (R3), so there is nothing to inspect. #14 and later features must re-check this.
- **Identifying or locating someone:** no names, contact details, IPs, devices or locations are stored or shown (R20, data table), and nothing links an account to a session (R3, R4). A participant can't learn who else in a session has an account.
- **Account enumeration:** there is no identifier to type, and every failed sign-in looks the same (R14).
- **Mass account creation / storage abuse:** site-wide cap of 200 per day (R10), challenges expire (R13), 10 passkeys and 20 sign-ins per account (R16, R21). The cap can be exhausted by one person, which blocks sign-ups (not sign-ins) for the rest of the UTC day: accepted for an early-stage product (Open question 7).
- **Stolen sign-in cookie:** limited to 30 days (R15), ended by sign-out everywhere (R19), and can't add passkeys or delete without the device (R23).
- **Catfishing / fake profiles, harassment, retaliation after rejection:** no profile, name, messaging or visibility to others exists in this slice, so there's no surface. Later features adding visible data must assess this.
- **Lost device / lost passkeys:** the account is unrecoverable (Assumption A3). Harm is low because the account holds little; the holder is encouraged to add a second passkey.

## Acceptance tests

**Entry point and separation**
- **AT1** (R1) Given a visitor who has never had an account, When they open the landing page, Then they see an "Account" link, and the rest of the page matches the page for a signed-in account holder.
- **AT2** (R2, R3) Given a signed-in account holder, When they create a session, a guest joins, both swipe and see results, Then no screen mentions accounts, and no session, participant, pick, swipe or result record contains the account ID.
- **AT3** (R2) Given a guest with no account, When they open a session link, join and swipe, Then they are never asked to sign in and every step works as today.
- **AT4** (R3) Given a signed-in account holder, When they load any session page or post any session action, Then the server doesn't read the account sign-in (checked by test on the session code paths).
- **AT5** (R4) Given two participants in one session, one with an account, When each views every session screen, Then neither screen nor any response differs based on account status.

**Creating an account**
- **AT6** (R5, R6, R9) Given a signed-out visitor on a passkey-capable device, When they choose "Create account" and complete the passkey prompt, Then an account with one passkey exists, they are signed in, and the account page shows today's created date and one passkey.
- **AT7** (R5) Given the create-account screen, When it is shown, Then it contains no text input fields.
- **AT8** (R6) Given a visitor who starts creating an account, When they cancel the passkey prompt (or it times out, or verification fails), Then no account, passkey or sign-in is stored and they see the account area signed out.
- **AT9** (R7, R8) Given an account registration, When the registration options are inspected, Then the passkey name is "Swipe it out", the user handle is random and contains no date or personal data, and attestation is "none"; and no authenticator model is stored.
- **AT10** (R10) Given 199 accounts created today (UTC), When a visitor creates one, Then it succeeds; Given 200 created today, When another visitor tries, Then they see "We can't create new accounts right now. Please try again tomorrow." and nothing is stored, and an existing holder can still sign in.
- **AT11** (R10) Given 200 accounts created on one UTC day, When the next UTC day starts, Then account creation works again.
- **AT12** (R11) Given a browser without passkey support, When the visitor opens the account area, Then they see the "This browser can't use passkeys" message, nothing is stored, and starting a session from the landing page still works.

**Signing in**
- **AT13** (R12) Given an account holder signed out on a device with their passkey, When they choose "Sign in" and pick the passkey, Then they are signed in without typing anything and see the account page.
- **AT14** (R13) Given a sign-in challenge issued 4 minutes 59 seconds ago, When a valid response arrives, Then sign-in succeeds; Given one issued 5 minutes 1 second ago, Then sign-in fails with the generic message.
- **AT15** (R13) Given a sign-in response that already succeeded once, When the same response is replayed, Then it fails with the generic message.
- **AT16** (R14) Given each failure (unknown passkey, passkey of a deleted account, removed passkey, expired challenge, reused challenge, bad signature, cancelled prompt), When sign-in is attempted, Then the visible message and the response are the same for all of them.
- **AT17** (R15) Given a sign-in started 29 days 23 hours ago, When the holder opens the account page, Then they are signed in; Given one started 30 days 1 minute ago, Then they are signed out; and using the app on day 29 does not move the end date.
- **AT18** (R16) Given an account with 20 active sign-ins, When the holder signs in a 21st time, Then the oldest sign-in is ended and the other 19 plus the new one remain.
- **AT19** (R17, R33) Given a sign-in, When the response headers, page HTML, URLs, server logs and analytics payloads are inspected, Then the token appears only in an httpOnly, Secure (production), SameSite cookie, and the database holds only its hash.

**Signing out**
- **AT20** (R18) Given a signed-in holder, When they sign out and the old cookie value is then sent again, Then the server treats the request as signed out.
- **AT21** (R19) Given a holder signed in on two browsers, When they choose "Sign out of all devices" on one, Then both browsers are signed out on their next request.

**Managing the account**
- **AT22** (R20) Given a signed-in holder with 2 passkeys, When they open the account page, Then they see the created date and two passkeys with date added and date last used, and nothing else about them (no device, browser, IP or location).
- **AT23** (R21, R23) Given a holder with 9 passkeys who confirmed with a passkey 1 minute ago, When they add a passkey, Then they have 10; When they try an 11th, Then they see "You can have up to 10 passkeys. Remove one to add another." and nothing is stored.
- **AT24** (R22) Given a holder with 2 passkeys, When they remove one (after confirmation), Then one remains and the removed passkey fails to sign in with the generic message.
- **AT25** (R22) Given a holder with 1 passkey, When they try to remove it, Then they see "This is your only passkey. To remove it, delete your account." and it remains.
- **AT26** (R23) Given a holder whose last passkey confirmation was 4 minutes 59 seconds ago, When they add a passkey, Then no new confirmation is asked; Given 5 minutes 1 second ago, Then they must confirm with a passkey first, and cancelling it changes nothing.
- **AT27** (R23, safety: shared device) Given someone else using a holder's signed-in browser without the device unlock, When they try to add their own passkey, remove a passkey or delete the account, Then each is refused because the passkey confirmation can't be completed.
- **AT28** (R24) Given the account page, When its response headers are inspected, Then it is marked private and not storable; and after signing out, pressing Back doesn't show the account page content.

**Deleting the account**
- **AT29** (R25, R26, R27) Given a signed-in holder with 2 passkeys, signed in on 2 browsers, When they choose "Delete account", confirm on the confirmation screen and complete the passkey confirmation, Then the account, both passkeys and all sign-ins are gone, both browsers are signed out, and they see the deletion confirmation telling them to remove the passkey from their passkey manager.
- **AT30** (R25) Given the confirmation screen, When the holder chooses "Keep my account", Then nothing is deleted.
- **AT31** (R28) Given a deleted account, When its passkey is used to sign in, Then sign-in fails with the generic message and no account is recreated.
- **AT32** (R26, R29) Given a test feature that ties a record to an account, When the account is deleted, Then that record is gone too; Given the deletion fails part-way (simulated database error), Then nothing is deleted, the holder stays signed in, and they see "We couldn't delete your account. Nothing was removed. Please try again."
- **AT33** (R26, R2) Given a holder who is also a participant in an active session, When they delete their account, Then the session, their participation and their swipes are unaffected (they were never linked).

**Retention**
- **AT34** (R30) Given an account whose last sign-in was 364 days ago, When the daily cleanup runs, Then it remains; Given 366 days ago, Then the cleanup deletes it with everything tied to it.
- **AT35** (R31) Given a sign-in that ended 2 days ago and a challenge that expired 2 days ago, When the daily cleanup runs, Then both are removed; active sign-ins remain.

**Data handling**
- **AT36** (R32) Given the account flows in a browser, When the network requests are inspected, Then the browser talks only to our own origin (no Supabase, no Google, no other third party).
- **AT37** (R33, R34) Given each account flow including failures, When server logs, error messages, analytics payloads and URLs are inspected, Then none contains an account ID, credential ID, public key or token; logs carry only fixed event names; no request to OpenAI or Google includes account data.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1  | AT1 |
| R2  | AT2, AT3, AT33 |
| R3  | AT2, AT4 |
| R4  | AT5 |
| R5  | AT6, AT7 |
| R6  | AT6, AT8 |
| R7  | AT9 |
| R8  | AT9 |
| R9  | AT6 |
| R10 | AT10, AT11 |
| R11 | AT12 |
| R12 | AT13 |
| R13 | AT14, AT15 |
| R14 | AT16, AT24, AT31 |
| R15 | AT17 |
| R16 | AT18 |
| R17 | AT19 |
| R18 | AT20 |
| R19 | AT21 |
| R20 | AT22 |
| R21 | AT23 |
| R22 | AT24, AT25 |
| R23 | AT23, AT26, AT27 |
| R24 | AT28 |
| R25 | AT29, AT30 |
| R26 | AT29, AT32, AT33 |
| R27 | AT29 |
| R28 | AT31 |
| R29 | AT32 |
| R30 | AT34 |
| R31 | AT35 |
| R32 | AT36 |
| R33 | AT19, AT37 |
| R34 | AT37 |

## Proposed copy
- Account area, signed out: title "Your account". Body: "Optional. Save things for next time. No name, email or password: just a passkey on this device." Buttons: "Create account", "Sign in with a passkey". Link back: "Back to start".
- Passkey name in the passkey manager: "Swipe it out".
- No passkey support: "This browser can't use passkeys. You can still start and join sessions without an account."
- Generic sign-in failure: "That didn't work. Try again, or create a new account."
- Sign-up cap: "We can't create new accounts right now. Please try again tomorrow."
- Passkey limit: "You can have up to 10 passkeys. Remove one to add another."
- Last passkey: "This is your only passkey. To remove it, delete your account."
- Account page hint under the passkey list: "Lost every passkey? Then the account can't be recovered. Add a passkey on another device to be safe."
- Delete confirmation screen: title "Delete your account?" Body: "This permanently deletes your account and everything saved in it, on every device. It can't be undone. Sessions you're in aren't affected." Buttons: "Delete account" (danger), "Keep my account".
- After deletion: "Your account is deleted. The passkey is still in your passkey manager but no longer works; you can remove it there."
- Deletion failure: "We couldn't delete your account. Nothing was removed. Please try again."

## Assumptions
- **A1:** Sign-in is by passkey only, implemented on our own server with our own tables, without Supabase Auth (Open question 1). This keeps "no email", "no Supabase Auth" and "browser never talks to Supabase/Google" intact.
- **A2:** The account stores no personal data beyond what passkeys require (Open question 2): no display name, no email.
- **A3:** There is no account recovery. Losing every passkey means losing the account; the person can create a new one (Open question 4).
- **A4:** Inactive accounts are deleted 12 months after the last sign-in, without warning (Open question 3).
- **A5:** The landing page always shows the same "Account" link, whatever the sign-in state, so the landing page stays static and doesn't read the account cookie. The account area itself shows signed-in or signed-out state.
- **A6:** Abuse protection is a site-wide cap of 200 new accounts per UTC day, with no per-IP limit (we don't store IPs) (Open question 7).
- **A7:** A sign-in lasts 30 days, fixed, not sliding (Open question 7).
- **A8:** Accounts follow the D28 launch gate: they may merge and run in production for personal testers, not be announced publicly before the Terms/Privacy spec ships and covers accounts (Open question 5).
- **A9:** WebAuthn verification uses one well-maintained server library rather than hand-written cryptography; this is a new dependency needing the user's OK (Open question 6).

## Open questions
1. **Sign-in method (and whether to use Supabase Auth).** This decides what personal data exists at all and which principles change.
   - (a) **Recommended:** passkeys only, on our own server and tables, no Supabase Auth. No email or third party; principles 6 and the "no Supabase Auth" rule stay as they are. Cost: unfamiliar to some people, no recovery without a second passkey, a WebAuthn library.
   - (b) Email one-time code or magic link. Familiar and recoverable, but stores an email address (contact data), needs a transactional email service (new hosted service; Supabase's built-in email isn't meant for production sending), and adds deliverability and email-abuse work. Could use Supabase Auth server-side only, or our own tables.
   - (c) Google and/or Apple sign-in. One tap for most people, but stores a provider account ID and usually an email, tells Google/Apple each time someone signs in, and the browser redirects to Google, which breaks principle 6 ("the browser never talks to Google"). Needs OAuth app setup and review.
   - (d) Passkeys now, with optional email added later as recovery (a separate spec).
2. **What personal data the account stores.**
   - (a) **Recommended:** nothing beyond passkey data and dates (as in *Data & visibility*).
   - (b) Plus an optional display name the holder types (for later features like #8). Adds moderation and identification risk.
   - (c) Plus an email for recovery or contact (overlaps with question 1b/4c).
3. **Retention of inactive accounts.**
   - (a) **Recommended:** delete 12 months after the last sign-in, no warning.
   - (b) 24 months after the last sign-in.
   - (c) 6 months after the last sign-in.
   - (d) Never delete automatically; only on the holder's request.
4. **Recovery when every passkey is lost.**
   - (a) **Recommended:** no recovery; prompt people to add a second passkey; they can make a new account.
   - (b) A one-time recovery code shown once at sign-up (no personal data, but people lose codes and it adds a flow).
   - (c) An optional recovery email (personal data, email service; see question 1b).
5. **Launch gate (Terms of Use and Privacy Policy pages).**
   - (a) **Recommended:** accounts join the existing D28 gate: they may merge and run in production for personal testers, and the Terms/Privacy spec must cover accounts before any public launch.
   - (b) Accounts stay hidden in production (no "Account" link) until the Terms/Privacy pages ship.
   - (c) Spec and ship the Terms/Privacy pages before building accounts.
6. **New dependency for passkey verification.** CLAUDE.md requires your OK for new dependencies.
   - (a) **Recommended:** allow one well-maintained, server-side WebAuthn library (e.g. SimpleWebAuthn's server package), pinned like the other dependencies.
   - (b) Write the WebAuthn verification ourselves with Node's crypto (no dependency, but security-sensitive code to own).
   - (c) Use Supabase Auth's passkey support instead, if it can be driven only from our server (needs checking; may conflict with principle 6).
7. **Limits: sign-up cap and sign-in length.**
   - (a) **Recommended:** 200 new accounts per UTC day site-wide; sign-ins last 30 days, fixed.
   - (b) 50 per day; sign-ins 30 days.
   - (c) No cap; sign-ins 90 days.
   - (d) 200 per day; sign-ins 30 days, extended on each visit (sliding).
8. **Data export ("download my data").**
   - (a) **Recommended:** not in this slice; the account page already shows everything we hold. Revisit with #14 when an account holds real content.
   - (b) Add a download of everything held about the account now.
9. **Legal check (no legal conclusions given here).** Points for a qualified person: whether passkey public keys and random account IDs are personal data; erasure obligations, including whether hosted database backups (Supabase plan backup retention) may keep deleted accounts for a time and how to state that; whether the account cookie needs consent or only disclosure; a minimum age for accounts; the Privacy Policy text.
   - (a) **Recommended:** handle these in the Terms/Privacy spec under the D28 gate, with a legal review before public launch.
   - (b) Get a legal review before building accounts.
   - (c) Set a minimum age now (e.g. 16+, stated at sign-up) and leave the rest to the Terms/Privacy spec.

## History
- 2026-11-22 draft written (issue #7, scoped as the identity foundation for #14).
