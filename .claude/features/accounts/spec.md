# Accounts: Google sign-in, sign out, account page and delete

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: accounts
Build order: new (GitHub issue #7; prerequisite for #14 My interests, and later #6 saved plans, #8 saved profiles, #10 account stats)
Depends on: core-loop (participant cookie model, `db:cleanup` workflow), design-system (tokens, components), plan-setup (landing page with `SetupLauncher`). No dependency on real-places, but shares its D28 launch gate (see *Beta gate: Terms, Privacy and legal points*).

## Summary
An optional account, created and signed into with **Google sign-in only** (D1), built on **Supabase Auth** with the Google provider and **`@supabase/ssr`** for cookie-based sign-ins (D2). Our server starts and finishes the sign-in, so the browser only passes through Supabase's and Google's sign-in pages and never runs Supabase code. The account keeps the person's **email and name** from Google, never the profile photo (D3). A signed-in person sees an account page (email, name, created date), can sign out here or on all devices, and can permanently delete the account. Accounts are never deleted automatically (D4). In this slice an account holds nothing else; it is the identity that #14 (My interests) will build on. Sessions keep working exactly as today with no account, and **an account is never linked to any session**.

**This changes CLAUDE.md**: the *Roles* section, principle 1 (new exception), principle 5 (new retention exceptions), principle 6 (narrow sign-in exception), the *Stack* line "no Supabase Auth", and the *Out of scope* line. Principles 2, 3, 4 and 7 are unchanged. Proposed wording is in *Proposed CLAUDE.md changes*.

## Decisions (user, 2026-11-22)
- **D1** Sign-in is Google only. No passkeys, email links or passwords. Apple sign-in may follow in a later spec.
- **D2** Build on Supabase Auth with the Google provider, using `@supabase/ssr` (approved new dependency). This reverses "no Supabase Auth" and, for sign-in only, "the browser never talks to Supabase" (principle 6).
- **D3** Stored: email and name. The Google profile photo is stripped. Our own tables reference only the account's auth user ID and never copy the email or name.
- **D4** No automatic deletion. An account is deleted only when its holder deletes it. Deletion removes the auth user and everything tied to it, and signs the person out everywhere.
- **D5** Recovery is through Google (whoever controls the Google account controls this account). There is no separate recovery flow.
- **D6** No privacy policy is written now. A Terms of Use and Privacy Policy covering accounts must exist before the app leaves beta. Leaving beta is the D28 public launch, which is already blocked.
- **D7** A person stays signed in until they sign out (Supabase's default refresh). "Sign out here" and "Sign out on all devices" both exist.
- **D8** No data export in this slice; revisit with #14.
- **D9** The legal points must be resolved before leaving beta, with a legal review then. No legal conclusions here.
- **D10** No sign-up cap of our own; Supabase Auth's built-in rate limits apply (R30).
- **D11** What Supabase Auth records on its own (sign-in IP address and user agent, the auth audit log with user ID and email, platform auth logs) is accepted as is and recorded as an exception to principle 1. We add no purge or cleanup code for it. Retention follows Supabase's defaults, and that retention goes on the before-leaving-beta legal review list.
- **D12** New server-only env var `SUPABASE_PUBLISHABLE_KEY` (approved): set in Vercel Production, `.env.local`, `.env.example` and as a CI placeholder. Never `NEXT_PUBLIC_*`, never sent to the browser.
- **D13** The Google OAuth app stays in Google's "Testing" mode during beta: only test users added by hand in Google Cloud (up to 100) can sign in. Publishing to all Google users needs a privacy policy link, so it waits for the Privacy Policy and belongs to the before-leaving-beta gate.
- **D14** Sign-in is off on Vercel preview deployments; production and local only. The real Google sign-in is checked on production after merge.
- **D15** Google's consent page naming the Supabase project address (`<project>.supabase.co`) instead of "Swipe it out" is accepted for beta, and revisited before leaving beta (Supabase custom domain).

## Problem & users
- **Visitor (anonymous, on the landing page):** today there is no way to be recognised across sessions. Issue #14 wants a reusable interests profile, which needs a persistent identity that survives the 7-day session expiry.
- **Account holder (new role):** someone who has signed in with Google at least once. Wants to sign in on their devices, see what the app keeps about them, sign out, and delete everything.
- **Creator / Guest:** unchanged. They never need an account, and nobody in a session can tell whether another participant has one.

What goes wrong today: every identity is a per-session cookie that dies with the session after 7 days, so nothing can be saved for later. Issue #7 also requires that deleting an account removes all of the person's data.

## Scope
**In scope**
- "Continue with Google" in an account area: the first sign-in creates the account, later sign-ins with the same Google account reach the same account.
- Server-started and server-finished sign-in (PKCE), with the sign-in cookies limited to the account area.
- Stripping the Google profile photo from stored profile data on every sign-in.
- An account page: email, name, created date; "Sign out", "Sign out on all devices", "Delete account".
- Permanent, immediate account deletion.
- An "Account" link on the landing page.
- Turning off every other Supabase Auth sign-in method.
- CLAUDE.md changes (Roles, principles 1, 5 and 6, Stack, Out of scope), recorded in the same PR.

**Out of scope** (this feature)
- The interests profile itself (#14), saved plans (#6), saved friend/group profiles (#8), account stats (#10), notifications.
- Linking an account to any session, participant, pick, swipe or result, including "my past sessions" or pre-filling picks.
- Apple sign-in, passkeys, email/password, magic links, phone sign-in.
- Editing the name or email in our app (they come from Google, R20).
- Profile photos or avatars of any kind.
- Data export (D8).
- The Terms of Use and Privacy Policy pages (D6).
- Admin tools; there is no admin role.

**Later**
- #14 My interests, the first consumer of the account. It must decide whether the sign-in cookie may reach pages outside the account area (R3 limits it to the account area) and whether any account-to-session link is stored. This spec allows neither.
- Apple sign-in (own spec).
- Data export (with #14).
- Terms of Use and Privacy Policy covering accounts (before leaving beta, D6).

## User stories
- As a visitor, I want to create an account with my Google account in a couple of taps so that I can save things later.
- As an account holder, I want to sign in on my phone and laptop with the same Google account so that my saved things follow me.
- As an account holder on a shared device, I want to sign out, here or everywhere, so that the next person can't use my account.
- As an account holder, I want to see exactly what the app keeps about me, and delete my account and everything in it in one step.
- As a guest, I want to join a session without being asked to sign in.

## Requirements

**Entry point and separation from sessions**
- **R1** The landing page must show an "Account" link that opens the account area. The landing page must otherwise look and behave the same whether or not the person has an account or is signed in (Assumption A1).
- **R2** Creating, joining, swiping in and seeing results of a session must never require, offer or prompt for an account. Every session screen behaves identically for a signed-in and a signed-out person.
- **R3** In this feature no session, participant, pick, swipe, pool or result record may reference an account. The server must not read the sign-in on any session page, session action or session route, and the browser must send the sign-in cookies only to the account area (Assumption A2).
- **R4** Nobody can learn whether another person has an account: there are no usernames, public pages, profile views or search, and no session screen shows account status.

**Signing in with Google**
- **R5** A signed-out person can choose "Continue with Google" in the account area. The first successful sign-in with a Google account creates an account; every later sign-in with the same Google account reaches the same account.
- **R6** Google is the only way to create or sign into an account. Email/password, magic links, one-time codes, phone, anonymous sign-in, passkeys and every other provider must be turned off in Supabase Auth, so they also fail when Supabase Auth is called directly with the project's key.
- **R7** The system must ask Google only for basic sign-in permissions: the person's identity, email address and name (`openid`, `email`, `profile`). No contacts, calendar, location, Drive or any other permission.
- **R8** Sign-in must be started and finished by our server (PKCE): a request to our server starts it and redirects the browser, the browser passes through Supabase Auth's sign-in endpoint and Google's consent page, and returns to our server's callback, which completes the sign-in. The browser never runs Supabase code, never receives a Supabase key, and makes no Supabase data request.
- **R9** An account must be created only when the callback completes successfully. A cancelled, denied or failed sign-in must create no account and store nothing in our tables.
- **R10** The one-time sign-in code and any error text from Google or Supabase must never be shown, logged, sent to analytics or kept in the URL of a page. The callback must always redirect to the account page with no query parameters, showing either the signed-in page or the generic failure (R11).
- **R11** Every failed sign-in (consent denied or cancelled, expired or reused code, missing or mismatched PKCE verifier, Supabase or Google unavailable, rate limited) must show one and the same generic message (proposed copy) and leave the person signed out. Sessions are unaffected.
- **R12** The Google profile photo must never be stored: any profile picture or avatar field Google provides must be removed from the stored profile data at the first sign-in and at every later sign-in, before the sign-in completes, and must never be shown (Assumption A3).
- **R13** Google's own access and refresh tokens for the person (provider tokens) must never be stored or used.
- **R14** The email and name are stored only in Supabase Auth's user and identity records. Our own tables may reference the account only by its auth user ID and must never copy the email, name or any other Google profile field.

**Staying signed in**
- **R15** After signing in, the person stays signed in on that browser until they sign out, sign out on all devices, or delete the account. We set no expiry of our own (D7; see Assumption A4 for the cookie's browser lifetime).
- **R16** Sign-in cookies must be httpOnly, Secure (in production) and SameSite=Lax, so page scripts (including analytics) can't read them.
- **R17** On every account page load and account action, the server must confirm the sign-in with Supabase Auth, not only by reading the cookie, so a sign-in ended elsewhere (R19, R23) stops working on the next request rather than when the short-lived token expires.

**Signing out**
- **R18** A signed-in account holder can sign out of this browser. The sign-in cookies are cleared and the sign-in ends on the server at once; presenting the old cookie values afterwards must be treated as signed out.
- **R19** A signed-in account holder can sign out of all devices. Every sign-in of the account ends at once, including the current one; other browsers are signed out on their next request.

**Account page**
- **R20** A signed-in account holder sees an account page showing only: their email, their name (or "No name from Google" when Google gave none), and the date the account was created. These are read-only in our app. When the person changes their email or name at Google, the page shows the new values after their next sign-in.
- **R21** Account pages must always show current state: they are never cached by the browser, a CDN or the server.

**Deleting the account**
- **R22** A signed-in account holder can delete their account from the account page, after a confirmation screen (proposed copy). No second Google sign-in is asked for (Assumption A5).
- **R23** Deletion must permanently remove, in one operation, the account's Supabase Auth user (with its email, name, Google identity and every sign-in) and all data any feature has tied to the account. Every device is signed out on its next request (R17). There is no grace period and no undo.
- **R24** After deletion the person sees a confirmation (proposed copy). It tells them that we no longer hold their data, and that the app stays listed in their Google Account's third-party connections until they remove it there. Signing in with Google again later creates a new, empty account.
- **R25** Any later feature that stores data tied to an account must be removed by the deletion of R23, and its spec must say so. A deletion that can't remove everything must leave the account intact and signed in, with an error message (proposed copy).
- **R26** An account is never deleted automatically, however long it is unused (D4).

**Data handling**
- **R27** Account data in our tables is read and written only by our server. Row-level security denies all access, with no policies or grants for `anon` or `authenticated`, as for every other table. The browser makes no direct data request to Supabase, for accounts or anything else.
- **R28** Auth user IDs, emails, names, sign-in codes and tokens must never be logged, sent to analytics, put in a URL or included in error messages. Logs about accounts use fixed event names only.
- **R29** The system must not send any account data to OpenAI, Google Places, Vercel Analytics or any other third party. Google receives only what its own sign-in flow involves.

**Limits and environments**
- **R30** Sign-in attempts are limited by Supabase Auth's built-in per-IP rate limits (in this repo's local config: 30 sign-ins and sign-ups per 5 minutes per IP, 150 token refreshes per 5 minutes per IP; hosted values as set in the Supabase dashboard, recorded in the plan). Hitting a limit shows the generic failure (R11). The system adds no sign-up cap of its own (D10).
- **R31** Google sign-in works in production and local development only (D14). On Vercel preview deployments the account area must say sign-in isn't available there (proposed copy) and start no sign-in.
- **R32** During beta, only Google accounts on the OAuth app's test-user list can sign in (D13). Any other Google account is refused by Google and must see the generic failure (R11), with no account created.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Auth user ID (random, generated by Supabase Auth) | Created at first sign-in | Server only; never shown | Until the holder deletes the account (R23); never automatically (R26) |
| Email | Google, at every sign-in | The holder (account page); the server; Supabase as host | As account |
| Name (Google's full name, if any) | Google, at every sign-in | The holder (account page); the server; Supabase as host | As account |
| Google identity record (Google's subject ID, plus email and name in its profile data; photo fields stripped, R12) | Google, at every sign-in | Server only | As account |
| Account created date, last sign-in date | Supabase Auth | The holder sees the created date; last sign-in not shown | As account |
| Sign-ins (session and refresh-token records) | Supabase Auth, at sign-in and refresh | Server only | Until sign-out, sign-out everywhere or account deletion |
| Sign-in cookies (access token, which carries the email and name; refresh token) | Set by our server | Holder's browser only (httpOnly, account area only) | Cleared at sign-out or deletion; otherwise up to the browser's cookie lifetime (A4) |
| PKCE code verifier cookie | Set by our server at sign-in start | Holder's browser only | Used once at the callback |
| Supabase Auth's own records: IP address and user agent per sign-in, auth audit log (event, user ID, email), platform auth logs | Supabase Auth, automatically | Project owner in the Supabase dashboard | Supabase's defaults; accepted as is (D11). Sign-in records go with the account at deletion; the audit log and platform logs are not purged by us. Retention is on the pre-beta legal review list |
| Google profile photo | Google | Nobody | Never stored (R12) |
| Google provider tokens | Google | Nobody | Never stored (R13) |

Not collected by our app: phone, password, location, contacts, any Google permission beyond identity, email and name, and any link between account and session.

## Privacy & safety review
1. **No personal data:** changes. Accounts add a justified exception (issue #7, needed by #14): the email and name from Google. The photo is stripped (R12), provider tokens are dropped (R13), and our tables hold only the auth user ID (R14). Supabase Auth also keeps sign-in IP addresses (approximate location), user agents and an audit log with the email on its own. This is accepted as is and recorded as an exception to principle 1's "no location" (D11). Proposed wording below.
2. **Nobody sees anyone else's individual swipes:** complies. Accounts are not linked to sessions (R3), so an account can't reveal anyone's swipes, including one's own past ones.
3. **Results only after everyone finishes:** complies; no session behaviour changes (R2).
4. **Unguessable links, fixed session size:** complies. No account is needed to join (R2), and accounts don't change capacity or what a visitor sees.
5. **Short retention:** changes. Accounts outlive the 7-day session expiry by design and are never deleted automatically (D4). Google learns that the person signed in to this app and keeps that under its own terms. Supabase backups and logs may hold deleted data for a while (D9, beta gate). Proposed wording below.
6. **Server-only data access:** changes, narrowly, for sign-in only (D2, R8). During sign-in the browser is redirected through Supabase Auth's endpoint and Google's consent page, and afterwards it holds Supabase sign-in cookies on our domain. It never runs Supabase code, has no Supabase key, and makes no Supabase data request (R8, R27). All app data stays server-only behind RLS deny-all. "The browser never talks to Google" gains the same narrow exception for Google's consent page.
7. **Cookieless, URL-masked analytics:** complies. The account URLs carry no codes or identifiers (R10). Sign-in cookies are httpOnly, so the analytics script can't read them (R16). No custom events are added (R28). Whether the functional sign-in cookie needs consent is a pre-beta legal point (D9).

**Environment variables and keys** (checked against `src/lib/db/client.ts`, `.env.example` and `@supabase/auth-js`)
- The browser needs **no** Supabase key and **no** new `NEXT_PUBLIC_*` variable, because sign-in starts and ends on our server (R8).
- The server-side `@supabase/ssr` client needs the project URL and a key. The URL is the existing `NEXT_PUBLIC_SUPABASE_URL`, which only server code reads today. No client module may reference it, or Next would inline it into the browser bundle (Assumption A6).
- The key is the project's **publishable key** in a new **server-only** variable, `SUPABASE_PUBLISHABLE_KEY` (D12, approved). It is set in Vercel Production, `.env.local`, `.env.example` and as a CI placeholder; never `NEXT_PUBLIC_*`, never sent to the browser. It isn't needed in Vercel Preview, because sign-in is off there (D14). The secret key must not be used in the sign-in client, because it bypasses RLS for any data call that client might make.
- Google's OAuth client ID and secret live in the Supabase dashboard (hosted) and, for local sign-in, in the local Supabase config's environment. They are never app env vars. Cloud sessions can't run a real Google sign-in, so tests use fakes and the real flow is a manual check.

**Proposed CLAUDE.md changes** (to apply in the build PR, after approval)
- *Roles*, replace "There are no accounts. A participant is …" with:
  > - **Account holder:** someone who has signed in with Google (accounts spec). An account is optional, never needed to create, join or swipe a session, and never linked to a session.
  >
  > Sessions need no account. A participant is a random token in an httpOnly cookie, and the database stores only its hash.
- *Principle 1*, add after the existing exceptions:
  > - Exception (accounts): an optional account is created only by Google sign-in. Supabase Auth stores the person's email and name from Google (user and identity records). It never stores the Google profile photo (stripped on every sign-in) or Google's tokens. Our own tables reference only the auth user ID and never copy the email or name. Email and name are shown only to the holder on the account page; never sent to OpenAI, Google Places or analytics; never logged or put in a URL; never linked to a session unless a later spec explicitly justifies it.
  > - Exception (accounts, Supabase Auth records): Supabase Auth itself records each sign-in's IP address (approximate location) and user agent, an auth audit log (events with the user ID and email), and platform auth logs. Accepted as is (accounts D11); we add no purge of our own, and retention follows Supabase's defaults (on the before-leaving-beta legal review list). Sign-in records go with the account at deletion.
- *Principle 5*, add:
  > - Known exception (accounts): an account and everything tied to it are kept until the holder deletes it, never automatically. Deletion is immediate and permanent, removes the Supabase Auth user and all account-owned data in one operation, and signs out every device. Any feature that ties data to an account must be covered by it. Google keeps its own record that the person signed in to the app, under Google's terms.
- *Principle 6*, replace "RLS denies everything, and the browser never talks to Supabase." with:
  > RLS denies everything, and the browser never talks to Supabase, except for sign-in (accounts). To sign in, our server starts a PKCE flow and redirects the browser through Supabase Auth's authorize endpoint and Google's consent page, back to our callback, which completes the sign-in. The browser then holds Supabase sign-in cookies (httpOnly, sent only to the account area). The browser never runs Supabase JS, has no Supabase key and makes no Supabase data calls. Sessions, participants, swipes, picks, pools, `llm_calls` and any account-owned tables stay server-only.

  and in "The browser never talks to Google", add: "(except Google's sign-in consent page, accounts)".
- *Stack*, replace "**Supabase Postgres** (no Supabase Auth)" with:
  > **Supabase Postgres**, plus **Supabase Auth** with the Google provider for accounts only, used from the server through `@supabase/ssr` (accounts spec). All other Supabase Auth methods are off.

  and add under it:
  > `SUPABASE_PUBLISHABLE_KEY` is server-only, read only by the sign-in client: set in Vercel Production and `.env.local` (documented in `.env.example`, placeholder in `ci.yml`); never Preview (sign-in is off there), cloud env or `NEXT_PUBLIC_*`, and never sent to the browser. The Google OAuth app is in Google's "Testing" mode (testers added by hand, up to 100) until the Privacy Policy exists.
- *Out of scope* line: replace "accounts" with "account features beyond Google sign-in, sign-out, the account page and deletion (accounts spec); Apple sign-in". Add Google sign-in (via Supabase Auth) to the list of allowed live APIs.
- Core-loop R18 ("no account") is superseded for account holders only; add a history line to `core-loop/spec.md`.

**Beta gate: Terms, Privacy and legal points** (D6, D9)
- "Leaving beta" means the D28 public launch: sharing beyond the owner's personal testers. Principle 5 already blocks it until Terms of Use and Privacy Policy pages exist (real-places launch blocker). Accounts may merge and run in production for personal testers, but before leaving beta the Terms/Privacy pages must also cover accounts: email and name from Google, Supabase Auth as the host, what Supabase records, the sign-in cookies, no automatic deletion, and how to delete. This spec writes no policy text.
- Google's OAuth consent screen asks for a privacy policy link before an app is published to all Google users. Until then, the OAuth app stays in Google's "Testing" mode, limited to test users added by hand, up to 100 (D13, R32). That fits the D28 gate. **Before leaving beta:** publish the OAuth app to all Google users once the Privacy Policy exists.
- **Before leaving beta:** revisit the consent page naming `<project>.supabase.co` instead of "Swipe it out" (D15), for example with Supabase's custom-domain add-on (paid plan, DNS setup).
- Legal points to resolve, with a legal review, before leaving beta (no conclusions here):
  - Supabase Auth's own records (sign-in IP addresses, user agents, audit log with email, platform auth logs), kept under Supabase's default retention (D11): whether that retention and their survival after account deletion are acceptable, and how to state it.
  - Whether deletion must also reach Supabase's database backups, how long they keep data, and how to state that.
  - Whether the functional sign-in cookies need consent or only disclosure.
  - A minimum age for accounts.
  - Whether keeping accounts with no automatic deletion (D4) is acceptable as storage limitation.
  - The Privacy Policy and Terms wording.

Abuse scenarios considered:
- **Shared or borrowed device** (partner, roommate, family): the next person could open a signed-in account page and see the email and name, or delete the account. Mitigations: "Sign out" and "Sign out on all devices" (R18, R19), and the account holds nothing else in this slice. Deletion has only a confirmation screen (Assumption A5); a stronger re-check would mean a second Google sign-in, which Google often completes without a password on the same device.
- **Controlling partner checking someone's activity:** the account holds no session history (R3), so there is nothing to inspect beyond email and name. #14 and later features must re-check this.
- **Identifying or locating someone:** email and name are visible only to the holder (R20). Nothing links an account to a session (R3, R4), so another participant can't learn someone's identity through a session. No location, contacts or photo is requested or stored (R7, R12).
- **Account enumeration:** there is no email field to probe, and every failure looks the same (R11).
- **Account creation through other Supabase Auth routes** (for example email sign-ups called directly with the publishable key): every other method is off (R6), and a direct-call test checks this (AT8).
- **Mass sign-ups / brute force:** Supabase Auth's per-IP limits (R30). Each account needs a real Google account, which raises the cost.
- **Stolen sign-in cookie:** httpOnly (R16). It is ended by "Sign out on all devices" (R19), with the check of R17 making that immediate.
- **Leaked sign-in code in logs:** the code is single-use and PKCE-bound (useless without the verifier cookie), and it never appears in a page URL or in our logs (R10, R28). Vercel's request logs record the callback URL, an accepted residual risk.
- **Catfishing / fake profiles, harassment, retaliation after rejection:** no profile, messaging or visibility to others exists in this slice, so there's no surface. Later features that show account data to others must assess this.
- **Losing access:** recovery is through Google (D5). Someone who takes over the person's Google account also gets this account; that risk sits with Google account security.

## Acceptance tests

**Entry point and separation**
- **AT1** (R1) Given a visitor who has never signed in, When they open the landing page, Then they see an "Account" link, and the rest of the page is identical to the page a signed-in holder sees.
- **AT2** (R2, R3) Given a signed-in account holder, When they create a session, a guest joins, both swipe and see results, Then no screen mentions accounts, and no session, participant, pick, swipe or result record contains the auth user ID.
- **AT3** (R2) Given a guest with no account, When they open a session link, join and swipe, Then they are never asked to sign in and every step works as today.
- **AT4** (R3) Given a signed-in account holder, When they load a session page or post a session action, Then the browser sends no sign-in cookie to it, and the session code paths don't read the sign-in (checked by a source test).
- **AT5** (R4) Given two participants in one session, one signed in, When each views every session screen, Then no screen or response differs based on account status.

**Signing in**
- **AT6** (R5, R8, R9, R20) Given a signed-out visitor, When they choose "Continue with Google" and approve on Google's consent page, Then they return to the account page signed in, an account exists, and the page shows their Google email, name and today's date as the created date.
- **AT7** (R5) Given an existing holder signed out on a second browser, When they continue with the same Google account, Then they reach the same account (same created date) and no second account is created.
- **AT8** (R6) Given the hosted and local Supabase Auth config, When email sign-up, password sign-in, magic link, OTP, phone, anonymous sign-in and another OAuth provider are each called directly with the project's publishable key, Then each fails and no user is created.
- **AT9** (R7) Given the redirect to Google, When its URL is inspected, Then the requested scopes are exactly `openid`, `email` and `profile`.
- **AT10** (R8) Given a full sign-in, When the browser's network requests and loaded scripts are inspected, Then the browser only navigates to our origin, Supabase Auth's authorize endpoint and Google's sign-in pages; no Supabase JS is loaded; and no Supabase key appears in any page, script or request the browser makes.
- **AT11** (R9, R11) Given a visitor who cancels or denies on Google's consent page, When they return, Then they see the generic failure message on the account page, are signed out, and no account exists.
- **AT12** (R10) Given a successful sign-in and a failed one with an error from Google, When the browser's final URL, page HTML, server logs and analytics payloads are inspected, Then the final URL is the account page with no query string, and the code and error text appear nowhere.
- **AT13** (R11) Given each failure (reused code, expired code, missing verifier cookie, verifier from another browser, Supabase Auth unreachable, rate limited), When the callback runs, Then the same generic message shows and the person is signed out.
- **AT14** (R12) Given a Google account with a profile photo, When it signs in for the first time and again later, Then the stored user and identity profile data contain no picture or avatar field after each sign-in, and no page shows a photo.
- **AT15** (R13) Given a completed sign-in, When the database and server state are inspected, Then no Google access or refresh token is stored.
- **AT16** (R14) Given the schema, When every table outside Supabase Auth's own is inspected, Then none has an email, name or Google profile column, and account references are auth user IDs only.

**Staying signed in and signing out**
- **AT17** (R15) Given a holder who signed in, When they return 60 days later on the same browser without signing out, Then they are still signed in (the token is refreshed).
- **AT18** (R16) Given a signed-in browser, When the cookies are inspected, Then every sign-in cookie is httpOnly, Secure (production), SameSite=Lax and scoped to the account area, and `document.cookie` shows none of them.
- **AT19** (R18) Given a signed-in holder, When they choose "Sign out" and the old cookie values are then replayed, Then the account page shows them signed out.
- **AT20** (R19, R17) Given a holder signed in on browsers A and B, When they choose "Sign out on all devices" on A, Then A is signed out, and B's next account page load shows it signed out, even though B's access token hasn't expired.

**Account page**
- **AT21** (R20) Given a signed-in holder, When they open the account page, Then it shows only email, name and created date; Given Google gave no name, Then it shows "No name from Google".
- **AT22** (R20) Given a holder who changed their name at Google, When they next sign in, Then the account page shows the new name.
- **AT23** (R21) Given the account page, When its response headers are inspected, Then it is private and not storable; and after signing out, pressing Back doesn't show the email or name.

**Deleting the account**
- **AT24** (R22, R23, R24) Given a holder signed in on browsers A and B, When on A they choose "Delete account" and confirm, Then the Supabase Auth user, its identity and all its sign-ins are gone, A shows the deletion confirmation, and B's next request is signed out.
- **AT25** (R22) Given the confirmation screen, When the holder chooses "Keep my account", Then nothing is deleted.
- **AT26** (R24) Given a deleted account, When the same person continues with Google again, Then a new account is created with today's created date and nothing from the old one.
- **AT27** (R23, R25) Given a test table that ties a record to an auth user, When the account is deleted, Then that record is gone too; Given the deletion fails (simulated Supabase Auth error), Then the user and record remain, the holder stays signed in, and they see "We couldn't delete your account. Nothing was removed. Please try again."
- **AT28** (R23, R2) Given a holder who is also a participant in an active session, When they delete their account, Then the session, their participation and their swipes are unaffected.
- **AT29** (R26) Given an account with no sign-in for 400 days, When the daily cleanup runs, Then the account still exists.

**Data handling**
- **AT30** (R27) Given the browser and the publishable key, When any table or function in the `public` schema is queried directly through Supabase's data API, Then access is denied; and pgTAP confirms RLS is on with no grants for `anon`/`authenticated` on account-owned tables.
- **AT31** (R28, R29) Given every account flow, including failures, When server logs, error messages, analytics payloads, URLs and outbound requests to OpenAI and Google Places are inspected, Then none contains an auth user ID, email, name, code or token, and logs carry only fixed event names.

**Limits and environments**
- **AT32** (R30) Given Supabase Auth's sign-in rate limit is reached for one IP, When another sign-in starts from that IP, Then the generic failure shows; and the plan records the hosted limit values.
- **AT33** (R31) Given a Vercel preview deployment, When a visitor opens the account area, Then they see "Sign-in isn't available on preview builds." and no redirect to Supabase or Google happens.
- **AT34** (R32, R11) Given the OAuth app in Testing mode, When a Google account that is not on the test-user list tries to sign in, Then Google refuses it, the account page shows the generic failure, and no account exists; When a listed tester signs in, Then it succeeds. (Manual check on production after merge, D14, together with AT6, AT7, AT9, AT11, AT14, AT17 and AT24 run against real Google.)

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1  | AT1 |
| R2  | AT2, AT3, AT28 |
| R3  | AT2, AT4 |
| R4  | AT5 |
| R5  | AT6, AT7 |
| R6  | AT8 |
| R7  | AT9 |
| R8  | AT6, AT10 |
| R9  | AT6, AT11 |
| R10 | AT12 |
| R11 | AT11, AT13, AT32, AT34 |
| R12 | AT14 |
| R13 | AT15 |
| R14 | AT16 |
| R15 | AT17 |
| R16 | AT18 |
| R17 | AT20 |
| R18 | AT19 |
| R19 | AT20 |
| R20 | AT6, AT21, AT22 |
| R21 | AT23 |
| R22 | AT24, AT25 |
| R23 | AT24, AT27, AT28 |
| R24 | AT24, AT26 |
| R25 | AT27 |
| R26 | AT29 |
| R27 | AT30 |
| R28 | AT12, AT31 |
| R29 | AT31 |
| R30 | AT32 |
| R31 | AT33 |
| R32 | AT34 |

## Proposed copy
- Account area, signed out: title "Your account". Body: "Optional. Save things for next time. We keep your email and name from Google, nothing else, and never link them to your sessions." Button: "Continue with Google" (following Google's sign-in button branding rules). Link back: "Back to start".
- Generic sign-in failure: "Sign-in didn't work. Please try again."
- Preview builds: "Sign-in isn't available on preview builds."
- Account page: title "Your account". Rows: "Email", "Name", "Account created". Empty name: "No name from Google". Note: "Your email and name come from Google. Change them there, and we'll update them next time you sign in." Buttons: "Sign out", "Sign out on all devices", "Delete account" (danger).
- Delete confirmation screen: title "Delete your account?" Body: "This permanently deletes your account and everything saved in it, and signs you out on every device. It can't be undone. Sessions you're in aren't affected." Buttons: "Delete account" (danger), "Keep my account".
- After deletion: "Your account is deleted. We no longer have your email or name. The app may still be listed under third-party connections in your Google Account; you can remove it there."
- Deletion failure: "We couldn't delete your account. Nothing was removed. Please try again."

## Assumptions
- **A1:** The landing page always shows the same "Account" link, whatever the sign-in state, so it stays static and doesn't read the sign-in. The account area shows the signed-in or signed-out state.
- **A2:** All account routes (start, callback, account page, sign-out, delete) live under one account path, and the sign-in cookies are scoped to that path, so the browser never sends them to session links. Token refresh happens only on account routes, with no site-wide request hook. #14 revisits this.
- **A3:** The photo is stripped where Supabase Auth stores Google's profile data (the user's metadata and the Google identity's data), on insert and on every update. Supabase rewrites these fields from Google on each sign-in. The plan confirms the exact field names (`avatar_url`, `picture`) and that a trigger on Supabase's auth tables is supported on the hosted project.
- **A4:** "Until they sign out" (D7) is bounded only by the browser's own cookie limit (about 400 days in current browsers, refreshed whenever the person visits the account area). We add no limit of our own.
- **A5:** Deletion needs only the confirmation screen, not a second Google sign-in, because the account holds only email and name in this slice. #14 may revisit this when the account holds more.
- **A6:** Sign-in is off on Vercel preview deployments, so Supabase's redirect allow-list needs only the production URL and local URLs, not a wildcard for preview domains (Open question 4).
- **A7:** The server uses the existing `NEXT_PUBLIC_SUPABASE_URL` for the project URL, read only by server code, and a new server-only `SUPABASE_PUBLISHABLE_KEY` (Open question 2).
- **A8:** During beta the Google OAuth app stays in "Testing" mode, so only test users added by hand in Google Cloud can sign in (Open question 3).

## Open questions
1. **What Supabase Auth records on its own.** Supabase Auth automatically stores each sign-in's IP address and user agent, an auth audit log (events with the user ID and email), and platform auth logs. CLAUDE.md principle 1 promises no location data; the plan must confirm exactly what the hosted project keeps and for how long.
   - (a) **Recommended:** accept it as a recorded exception in principle 1. Deletion also removes that person's audit-log rows (if Supabase allows), and the daily cleanup purges audit-log rows older than 30 days. Platform log retention is listed for the pre-beta legal review.
   - (b) Accept it as is, recorded in principle 1 and left to Supabase's own retention.
   - (c) Also blank the IP and user agent on sign-in records with a trigger. This edits Supabase's internal tables, which may break on Supabase upgrades.
2. **New server-only env var for the sign-in client.**
   - (a) **Recommended:** add `SUPABASE_PUBLISHABLE_KEY`, server-only (never `NEXT_PUBLIC_*`), in Vercel Production, `.env.local` and a CI placeholder. The browser still gets no key.
   - (b) Reuse `SUPABASE_SECRET_KEY` for the sign-in client. No new variable, but a client that handles user sign-ins would hold a key that bypasses RLS.
3. **Google OAuth app status during beta.**
   - (a) **Recommended:** keep it in "Testing" mode (only test users added by hand) until the Privacy Policy exists, matching the D28 gate.
   - (b) Publish to all Google users now. Google asks for a privacy policy link on the consent screen, which D6 defers.
4. **Sign-in on Vercel preview deployments.**
   - (a) **Recommended:** off on previews (production and local only). No wildcard redirect URL, and previews can't create real accounts in the shared hosted project.
   - (b) On for previews, using a wildcard redirect URL for the project's preview domain. Branches can be tested end to end, but previews create real accounts in the shared hosted project, and a wildcard redirect is a wider target.
5. **The name Google's consent page shows.** Without a custom domain, Google's consent page says the person is continuing to the Supabase project's address (`<project>.supabase.co`), not "Swipe it out".
   - (a) **Recommended:** accept it for beta and revisit before leaving beta.
   - (b) Use Supabase's custom-domain add-on now (paid; needs a paid Supabase plan and DNS setup).

## History
- 2026-11-22 draft written (issue #7, scoped as the identity foundation for #14): passkeys, no Supabase Auth.
- 2026-11-22 revised after the user's answers (D1–D10): Google sign-in only via Supabase Auth and `@supabase/ssr` with a server-run PKCE flow; email and name kept, photo stripped; no automatic deletion; signed in until sign-out; no sign-up cap (Supabase rate limits); no data export; Terms/Privacy and legal points moved to the pre-beta (D28) gate. Passkey requirements removed. New open questions 1–5.
