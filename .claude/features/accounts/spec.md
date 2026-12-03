# Accounts: Google or password sign-in, sign out, account page and delete

Status: shipped <!-- draft → approved (user only) → building → shipped -->
Slug: accounts
Build order: new (GitHub issue #7; prerequisite for #14 My interests, and later #6 saved plans, #8 saved profiles, #10 account stats)
Depends on: core-loop (participant cookie model, `db:cleanup` workflow), design-system (tokens, components; **a design snapshot refresh is needed before building**: a Google sign-in button and a danger Button variant, see *UI and design*), plan-setup (landing page with `SetupLauncher`). No dependency on real-places, but shares its D28 launch gate (see *Beta gate: Terms, Privacy and legal points*).

## Summary
An optional account, built on **Supabase Auth** and used only from our server through **`@supabase/ssr`** (D2). There are two ways to sign in:
- **Google sign-in** (D1). The first sign-in creates the account.
- **Email and password**, for accounts the owner creates by hand for testers (D16). Nobody can sign up with a password themselves, and the system never sends email (D17).

The browser never runs Supabase code or holds a Supabase key. Google sign-in passes through Supabase's and Google's sign-in pages; a password is posted to our server. The account keeps the person's **email and name** (from Google, or set by the owner), never a profile photo (D3). A signed-in person sees an account page (email, name, created date), can sign out here or on all devices, and can permanently delete the account. Accounts are never deleted automatically (D4).

In this slice an account holds nothing else; it is the identity that #14 (My interests) will build on. Sessions keep working exactly as today with no account, and **an account is never linked to any session**.

**This changes CLAUDE.md**: the *Roles* section, principle 1 (new exceptions), principle 5 (new retention exception), principle 6 (narrow sign-in exception), the *Stack* line "no Supabase Auth", and the *Out of scope* line. Principles 2, 3, 4 and 7 are unchanged. Proposed wording is in *Proposed CLAUDE.md changes*.

## Decisions (user, 2026-11-22)
- **D1** Google sign-in, with no passkeys or magic links. Apple sign-in may follow in a later spec. (Amended by D16: owner-created email-and-password accounts also exist.)
- **D2** Build on Supabase Auth with the Google provider, using `@supabase/ssr` (approved new dependency). This reverses "no Supabase Auth" and, for sign-in only, "the browser never talks to Supabase" (principle 6).
- **D3** Stored: email and name. The Google profile photo is stripped. Our own tables reference only the account's auth user ID and never copy the email or name.
- **D4** No automatic deletion. An account is deleted only when its holder deletes it. Deletion removes the auth user and everything tied to it, and signs the person out everywhere.
- **D5** Recovery for Google accounts is through Google (whoever controls the Google account controls this account). Password accounts are recovered by the owner resetting the password (D17).
- **D6** No privacy policy is written now. A Terms of Use and Privacy Policy covering accounts must exist before the app leaves beta. Leaving beta is the D28 public launch, which is already blocked.
- **D7** A person stays signed in until they sign out (Supabase's default refresh). "Sign out" and "Sign out on all devices" both exist.
- **D8** No data export in this slice; revisit with #14.
- **D9** The legal points must be resolved before leaving beta, with a legal review then. No legal conclusions here.
- **D10** No sign-up cap of our own; Supabase Auth's built-in rate limits apply (R38).
- **D11** What Supabase Auth records on its own is accepted as is and recorded as an exception to principle 1: sign-in IP address and user agent, the auth audit log with user ID and email, and platform auth logs. We add no purge or cleanup code for it. Retention follows Supabase's defaults, and that retention goes on the before-leaving-beta legal review list.
- **D12** New server-only env var `SUPABASE_PUBLISHABLE_KEY` (approved). It is set in Vercel Production, `.env.local`, `.env.example` and as a CI placeholder. Never `NEXT_PUBLIC_*`, never sent to the browser.
- **D13** The Google OAuth app stays in Google's "Testing" mode during beta: only test users added by hand in Google Cloud (up to 100) can sign in with Google. Publishing to all Google users needs a privacy policy link, so it waits for the Privacy Policy and belongs to the before-leaving-beta gate. D16 doesn't change this.
- **D14** Sign-in is off on Vercel preview deployments; production and local only. Real sign-in is checked on production after merge.
- **D15** Google's consent page names the Supabase project address (`<project>.supabase.co`) instead of "Swipe it out". This is accepted for beta and revisited before leaving beta (Supabase custom domain).
- **D16** Email-and-password sign-in alongside Google, for quick tester onboarding.
  - The owner creates each tester's account by hand in the Supabase dashboard (email and password, marked confirmed).
  - Public email sign-up is disabled, including through direct Supabase calls with the publishable key.
  - The sign-in screen offers "Continue with Google" and an email-and-password form that posts to our server. The server signs in through Supabase.
  - The form shows one generic error for every failure. The email and password are never logged.
  - Deletion and sign-out on all devices work the same for both kinds of account.
- **D17** No email-sending service: no confirmation emails, no "forgot password", no magic links. A tester who forgets their password asks the owner to reset it in the dashboard.
- **D18** "Change password" is never offered. Testers keep the password the owner set; only the owner resets passwords, in the dashboard. **Consequence:** the owner knows every password-account tester's password and can sign in as them. The #14 spec (and any later spec that stores data in an account) must account for this, and it is on the before-leaving-beta list.

## Problem & users
- **Visitor (anonymous, on the landing page):** today there is no way to be recognised across sessions. Issue #14 wants a reusable interests profile, which needs a persistent identity that survives the 7-day session expiry.
- **Account holder (new role):** someone who has signed in with Google at least once, or whose password account the owner created. Wants to sign in on their devices, see what the app keeps about them, sign out, and delete everything.
- **Owner:** the person running the app. Creates password accounts for testers and resets their passwords in the Supabase dashboard. This is not an in-app role, and there are no admin screens.
- **Creator / Guest:** unchanged. They never need an account, and nobody in a session can tell whether another participant has one.

What goes wrong today: every identity is a per-session cookie that dies with the session after 7 days, so nothing can be saved for later. Issue #7 also requires that deleting an account removes all of the person's data.

## Scope
**In scope**
- An account area with "Continue with Google" and an email-and-password form.
  - Google: the first sign-in creates the account; later sign-ins with the same Google account reach the same account.
  - Password: signs into an account the owner created.
- Google sign-in started and finished by our server (PKCE). Password sign-in posted to our server. The sign-in cookies are limited to the account area.
- Turning off public sign-up for email accounts and every other Supabase Auth method. Owner-created password accounts and Google sign-up stay on.
- Stripping the Google profile photo from stored profile data on every sign-in.
- An account page: email, name, created date; "Sign out", "Sign out on all devices", "Delete account".
- Permanent, immediate account deletion.
- An "Account" link on the landing page.
- CLAUDE.md changes (Roles, principles 1, 5 and 6, Stack, Out of scope), recorded in the same PR.

**Out of scope** (this feature)
- The interests profile itself (#14), saved plans (#6), saved friend/group profiles (#8), account stats (#10), notifications.
- Linking an account to any session, participant, pick, swipe or result, including "my past sessions" or pre-filling picks.
- Public password sign-up, any email sent by the system (confirmation, password reset, magic link, one-time code, change notices), "forgot password".
- Changing the password (never, D18), email or name in our app (Google values come from Google, R28).
- Apple sign-in, passkeys, phone sign-in.
- Profile photos or avatars of any kind.
- Data export (D8).
- The Terms of Use and Privacy Policy pages (D6).
- Admin screens in the app; the owner uses the Supabase dashboard.

**Later**
- #14 My interests, the first consumer of the account. It must decide two things this spec allows neither of: whether the sign-in cookies may reach pages outside the account area (R3 limits them to it), and whether any account-to-session link is stored. It must also account for the owner knowing password-account testers' passwords (D18).
- Apple sign-in (own spec).
- Data export (with #14).
- Terms of Use and Privacy Policy covering accounts (before leaving beta, D6).

## User stories
- As a visitor, I want to create an account with my Google account in a couple of taps so that I can save things later.
- As a tester the owner set up, I want to sign in with the email and password I was given so that I can try accounts without a Google account in the tester list.
- As an account holder, I want to sign in on my phone and laptop so that my saved things follow me.
- As an account holder on a shared device, I want to sign out, here or everywhere, so that the next person can't use my account.
- As an account holder, I want to see exactly what the app keeps about me, and delete my account and everything in it in one step.
- As a guest, I want to join a session without being asked to sign in.

## Requirements

**Entry point and separation from sessions**
- **R1** The landing page must show an "Account" link that opens the account area. The landing page must otherwise look and behave the same whether or not the person has an account or is signed in (Assumption A1).
- **R2** Creating, joining, swiping in and seeing results of a session must never require, offer or prompt for an account. Every session screen behaves identically for a signed-in and a signed-out person. A solo session can also be started from Friends & groups; the session itself is the same as any other (group-profiles).
- **R3** In this feature no session, participant, pick, swipe, pool or result record may reference an account. The server must not read the sign-in on any session page, session action or session route. The browser must send the sign-in cookies only to the account area (Assumption A2).
- **R4** Nobody can learn whether another person has an account: there are no usernames, public pages, profile views or search, and no session screen shows account status.

**Sign-in methods**
- **R5** The signed-out account area must offer exactly two ways to sign in: "Continue with Google" and an email-and-password form (proposed copy).
- **R6** Only two things can create an account: a first Google sign-in, and the owner adding a user in the Supabase dashboard. Public sign-up with email (password, magic link or one-time code), phone, anonymous sign-in, passkeys and every other provider must be impossible. This holds when Supabase Auth is called directly with the project's publishable key, not only in our UI (Assumption A9 records how).

**Signing in with Google**
- **R7** The first successful Google sign-in with a Google account creates an account. Every later sign-in with the same Google account reaches the same account.
- **R8** The system must ask Google only for basic sign-in permissions: the person's identity, email address and name (`openid`, `email`, `profile`). No contacts, calendar, location, Drive or any other permission.
- **R9** Google sign-in must be started and finished by our server (PKCE):
  - a request to our server starts it and redirects the browser;
  - the browser passes through Supabase Auth's sign-in endpoint and Google's consent page;
  - the browser returns to our server's callback, which completes the sign-in.

  The browser never runs Supabase code, never receives a Supabase key, and makes no Supabase data request.
- **R10** If Google consent is denied or cancelled, or Google refuses the account, no account may be created and nothing stored in our tables. Supabase Auth creates the Google user at its own callback, before our server finishes the sign-in. So if our completion step fails after Google approved, Supabase may keep a never-signed-in account (email and name, no sign-in), and the person's next successful Google sign-in reaches that same account. We make no compensating delete (user decision, 2026-11-22). Nothing in our own tables is written for it.
- **R11** The one-time sign-in code and any error text from Google or Supabase must never be shown, logged, sent to analytics or kept in the URL of a page. The callback must always redirect to the account page with no query parameters, showing either the signed-in page or the generic failure (R12). The failure notice is cleared once it has been shown, so it does not reappear on a later visit.
  - The callback may sign out or clear cookies only when this browser started the flow (its PKCE verifier cookie is present). A callback visit without a verifier cookie leaves any existing sign-in untouched (logout-CSRF protection).
  - A Google sign-in started on a production host other than the canonical one is first redirected to the canonical `/account`, so the verifier cookie and the callback are on the same host.
- **R12** Every failed Google sign-in must show one and the same generic message (proposed copy) and leave the person signed out. This covers: consent denied or cancelled, expired or reused code, missing or mismatched PKCE verifier, Supabase or Google unavailable, rate limited, and a Google account not on the test-user list. Sessions are unaffected.
- **R13** The Google profile photo must never be stored. Any profile picture or avatar field Google provides must be removed from the stored profile data at the first sign-in and at every later sign-in, before the sign-in completes, and must never be shown (Assumption A3).
- **R14** Google's own access and refresh tokens for the person (provider tokens) must never be stored or used.
- **R15** When a Google sign-in uses the same verified email as an existing account (for example a tester's password account), it must reach that existing account, not create a second one (Assumption A8).

**Signing in with email and password**
- **R16** Our app has no password sign-up form. Password accounts exist only when the owner creates them in the Supabase dashboard, with an email, a password and the email marked confirmed. A name is set only if the owner adds one.
- **R17** The email-and-password form must post to our server (a Server Action or Route Handler), which signs in through Supabase Auth on the server. The browser never runs Supabase code and never receives a Supabase key. The form must never put the email or password in a URL.
- **R18** Every failed password sign-in must show one and the same message (proposed copy) and the same response, and leave the person signed out. This covers: unknown email, wrong password, an account that has no password (Google-only), empty or malformed input, rate limited, and Supabase unavailable. The message and response must not reveal whether an account exists for the email. The password field is cleared after a failure. Supabase being unreachable shows this same message too (user decision, code review).
- **R19** The email and password must never be logged, sent to analytics, put in a URL, included in an error message or stored by our app. The password is never echoed back to the page. Supabase Auth stores only its own hash of the password.
- **R20** The system must send no email of any kind. Our app offers no "forgot password", magic link, one-time code or confirmation flow, and no custom email sender is configured in Supabase Auth (Assumption A10). The form tells people with a forgotten password to ask the person who set up their account (proposed copy).
- **R21** Our app never offers a way to change the password (D18). The owner changes it in the dashboard on request.

**Staying signed in** (both kinds of account)
- **R22** After signing in, the person stays signed in on that browser until they sign out, sign out on all devices, or delete the account. We set no expiry of our own (D7; Assumption A4 covers the cookie's browser lifetime).
- **R23** Sign-in cookies must be httpOnly, Secure (in production) and SameSite=Lax, so page scripts (including analytics) can't read them.
- **R24** On every account page load and account action, the server must confirm the sign-in with Supabase Auth, not only by reading the cookie. A sign-in ended elsewhere (R26, R31) must then stop working on the next request, not only when the short-lived token expires.

**Signing out** (both kinds of account)
- **R25** A signed-in account holder can sign out of this browser. The sign-in cookies are cleared and the sign-in ends on the server at once. Old cookie values presented afterwards must be treated as signed out.
- **R26** A signed-in account holder can sign out of all devices. Every sign-in of the account, Google or password, ends at once, including the current one. Other browsers are signed out on their next request.
- **R42** If sign-out (here or on all devices) fails, for example because Supabase Auth is unavailable, the person must stay signed in, see "Couldn't sign out. Please try again." (proposed copy), and no sign-in cookies are cleared. The page must never show a signed-out state while the sign-in still works on the server.
- **R43** If Supabase Auth can't be reached when a holder loads the account page (the sign-in check of R24 fails for a reason other than an invalid or absent sign-in), the page must show "Couldn't load your account right now. Please try again." with a retry (proposed copy), and no sign-in cookies are cleared. It must never show the signed-out view while sign-in cookies are present but can't be checked. An invalid, expired or revoked sign-in still shows the signed-out view.

**Account page**
- **R27** Account pages must always show current state: they are never cached by the browser, a CDN or the server.
- **R28** A signed-in account holder sees an account page showing only three things: their email, their name (or "No name" when there is none) and the date the account was created. These are read-only in our app. For Google accounts, a new email or name set at Google shows after the next Google sign-in.

**Deleting the account** (both kinds of account)
- **R29** A signed-in account holder can delete their account from the account page, after a confirmation screen (proposed copy). No second sign-in is asked for (Assumption A5).
- **R30** Deletion must permanently remove, in one operation, the account's Supabase Auth user and all data any feature has tied to the account. The Supabase Auth user includes the email, name, password hash, Google identity and every sign-in. There is no grace period and no undo.
- **R31** After deletion, every device is signed out on its next request (R24).
- **R32** After deletion the person sees a confirmation (proposed copy) saying we no longer hold their data. For a Google account, it adds that the app stays listed in their Google Account's third-party connections until they remove it there. A later Google sign-in creates a new, empty account. A deleted password account can't sign in again unless the owner creates it anew. The confirmation "Your account is deleted." is a server-read notice that lasts 30 seconds: it survives the action's re-render, and reopening the account page within those 30 seconds shows it once more.
- **R33** Any later feature that stores data tied to an account must be removed by the deletion of R30, and its spec must say so. A deletion that can't remove everything must leave the account intact and signed in, with an error message (proposed copy).
- **R34** An account is never deleted automatically, however long it is unused (D4).

**Data handling**
- **R35** Account data in our tables is read and written only by our server. Row-level security denies all access, with no policies or grants for `anon` or `authenticated`, as for every other table. The browser makes no direct data request to Supabase, for accounts or anything else.
- **R36** These must never be logged, sent to analytics, put in a URL or included in error messages: auth user IDs, emails, names, passwords, sign-in codes and tokens. Logs about accounts use fixed event names only.
- **R37** The system must not send any account data to OpenAI, Google Places, Vercel Analytics or any other third party. Google receives only what its own sign-in flow involves.
- **R38** Email and name are stored only in Supabase Auth's user and identity records. Our own tables may reference the account only by its auth user ID. They must never copy the email, name or any other profile field.

**Limits and environments**
- **R39** Supabase Auth's built-in rate limits are the protection against brute force and mass sign-up (D10). In this repo's local config they are 30 sign-ins and sign-ups per 5 minutes per IP and 150 token refreshes per 5 minutes per IP; the plan records the hosted values. Hitting a limit shows the generic failure (R12, R18). An attempt that fails because Supabase can't be reached is not counted toward our per-email limit (A11).
  - The plan must check that these limits count each person's IP and not our server's IP, since password sign-in, code exchange and refresh are called from our server.
  - If the limits are missing or count only our server's IP, the plan adds our own limit of 10 failed password sign-ins per email per 15 minutes (Assumption A11). It does not store IPs. Expired attempt rows (a keyed hash of the email only) are purged on every password attempt and by the daily cleanup, so a row can remain up to about a day after its 15-minute window (user decision, 2026-11-22).
- **R40** Sign-in works in production and local development only (D14). On Vercel preview deployments the account area must say sign-in isn't available there (proposed copy). It shows neither sign-in option and starts no sign-in.
- **R41** During beta, only Google accounts on the OAuth app's test-user list can sign in with Google (D13). Any other Google account is refused by Google, sees the generic failure (R12), and no account is created.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Auth user ID (random, generated by Supabase Auth) | Created at first Google sign-in or by the owner | Server; owner in the dashboard; never shown in the app | Until the holder deletes the account (R30); never automatically (R34) |
| Email | Google at every Google sign-in, or the owner at creation | The holder (account page); the server; owner in the dashboard | As account |
| Name | Google at every Google sign-in (if any); for password accounts only if the owner sets one | The holder (account page); the server; owner in the dashboard | As account |
| Password hash | Supabase Auth, from the password the owner sets | Nobody (Supabase internal) | As account; replaced when the owner resets it |
| Initial password (plain) | Chosen by the owner, given to the tester outside the app | Owner and tester | Not stored by us; the owner knows it for as long as the account exists, since testers can't change it (D18) |
| Google identity record (Google's subject ID, plus email and name in its profile data; photo fields stripped, R13) | Google, at every Google sign-in | Server only | As account |
| Account created date, last sign-in date | Supabase Auth | The holder sees the created date; last sign-in isn't shown | As account |
| Sign-ins (session and refresh-token records) | Supabase Auth, at sign-in and refresh | Server only | Until sign-out, sign-out everywhere or account deletion |
| Sign-in cookies (access token, which carries the email and name; refresh token) | Set by our server | Holder's browser only (httpOnly, account area only) | Cleared at sign-out or deletion; otherwise up to the browser's cookie lifetime (A4) |
| PKCE code verifier cookie (Google only) | Set by our server at sign-in start | Holder's browser only | Used once at the callback |
| Never-signed-in Google account (email, name, Google identity; photo stripped) left when our completion step fails after Google approved (R10) | Google, via Supabase Auth's own callback | Owner in the Supabase dashboard; the person, once a later Google sign-in reaches it | As account: kept until the person signs in and deletes it, or the owner removes it by hand; no automatic or compensating delete |
| Failed password attempt rows (only if the plan adds our own limit, R39): a keyed hash of the email and attempt times | Our server, on failed password sign-ins | Server only | Window 15 minutes; expired rows purged on every password attempt and by the daily cleanup, so up to about a day |
| Typed email and password on the sign-in form | The tester, per attempt | Our server in memory, passed to Supabase Auth | Not stored or logged by us (R19) |
| Supabase Auth's own records: IP address and user agent per sign-in, auth audit log (event, user ID, email), platform auth logs | Supabase Auth, automatically | Owner in the Supabase dashboard | Supabase's defaults; accepted as is (D11). Sign-in records go with the account at deletion; we don't purge the audit log or platform logs. Retention is on the pre-beta legal review list |
| Google profile photo | Google | Nobody | Never stored (R13) |
| Google provider tokens | Google | Nobody | Never stored (R14) |

Not collected by our app: phone, location, contacts, photos, any Google permission beyond identity, email and name, and any link between account and session.

## Privacy & safety review
1. **No personal data:** changes. Accounts add a justified exception (issue #7, needed by #14): an email and name, from Google or set by the owner, plus Supabase's password hash for password accounts.
   - The photo is stripped (R13), provider tokens are dropped (R14), and our tables hold only the auth user ID (R38).
   - A Google sign-in that Google approved but our server failed to complete can leave a never-signed-in account (email and name) in Supabase Auth, with no compensating delete (R10). The person's next Google sign-in reaches it and they can delete it then; otherwise it stays until the owner removes it.
   - Supabase Auth also keeps sign-in IP addresses (approximate location), user agents and an audit log with the email. This is accepted as is and recorded as an exception to principle 1's "no location" (D11).
   - Proposed wording is below.
2. **Nobody sees anyone else's individual swipes:** complies. Accounts are not linked to sessions (R3), so an account can't reveal anyone's swipes, including one's own past ones.
3. **Results only after everyone finishes:** complies; no session behaviour changes (R2).
4. **Unguessable links, fixed session size:** complies. No account is needed to join (R2), and accounts don't change capacity or what a visitor sees.
5. **Short retention:** changes. Accounts outlive the 7-day session expiry by design and are never deleted automatically (D4). Google learns that the person signed in to this app and keeps that under its own terms. Supabase backups and logs may hold deleted data for a while (D9, beta gate). Proposed wording is below.
6. **Server-only data access:** changes, narrowly, for sign-in only (D2).
   - For Google sign-in (R9), the browser is redirected through Supabase Auth's endpoint and Google's consent page.
   - For password sign-in (R17), the browser posts only to our server.
   - Afterwards the browser holds Supabase sign-in cookies on our domain. It never runs Supabase code, has no Supabase key, and makes no Supabase data request (R35).
   - All app data stays server-only behind RLS deny-all. "The browser never talks to Google" gains the same narrow exception for Google's consent page.
7. **Cookieless, URL-masked analytics:** complies. The account URLs carry no codes, emails or identifiers (R11, R17). Sign-in cookies are httpOnly, so the analytics script can't read them (R23). No custom events are added (R36). Whether the functional sign-in cookie needs consent is a pre-beta legal point (D9).

**Environment variables and keys** (checked against `src/lib/db/client.ts`, `.env.example` and `@supabase/auth-js`)
- The browser needs **no** Supabase key and **no** new `NEXT_PUBLIC_*` variable, because both sign-in methods run on our server (R9, R17).
- The server-side `@supabase/ssr` client needs the project URL and a key.
  - The URL is the existing `NEXT_PUBLIC_SUPABASE_URL`, which only server code reads today. No client module may reference it, or Next would inline it into the browser bundle (Assumption A6).
  - The key is the project's **publishable key** in a new **server-only** variable, `SUPABASE_PUBLISHABLE_KEY` (D12). It is set in Vercel Production, `.env.local`, `.env.example` and as a CI placeholder; never `NEXT_PUBLIC_*`, never sent to the browser. Vercel Preview doesn't need it, because sign-in is off there (D14).
  - The secret key must not be used in the sign-in client, because it bypasses RLS for any data call that client might make. Deletion (an admin call) uses the existing server-only secret-key client.
- Google's OAuth client ID and secret live in the Supabase dashboard (hosted) and, for local sign-in, in the local Supabase config's environment. They are never app env vars. Cloud sessions can't run a real Google sign-in, so tests use fakes, and the real flow is a manual check on production (D14).

**Proposed CLAUDE.md changes** (to apply in the build PR, after approval)
- *Roles*, replace "There are no accounts. A participant is …" with:
  > - **Account holder:** someone with an optional account: signed in with Google, or given an email-and-password account the owner created (accounts spec). An account is never needed to create, join or swipe a session, and never linked to a session.
  >
  > Sessions need no account. A participant is a random token in an httpOnly cookie, and the database stores only its hash.
- *Principle 1*, add after the existing exceptions:
  > - Exception (accounts): an optional account is created by a first Google sign-in or by the owner in the Supabase dashboard (email and password; public password sign-up is off). Supabase Auth stores the email and name (from Google, or set by the owner), Supabase's own password hash for password accounts, and the Google identity. It never stores a profile photo (stripped on every Google sign-in) or Google's tokens. Our own tables reference only the auth user ID and never copy the email or name. Email and name are shown only to the holder on the account page. They are never sent to OpenAI, Google Places or analytics, and never logged or put in a URL. Passwords are never logged or stored by us. No account is linked to a session unless a later spec explicitly justifies it. The system sends no email.
  > - Exception (accounts, Supabase Auth records): Supabase Auth itself records each sign-in's IP address (approximate location) and user agent, an auth audit log (events with the user ID and email), and platform auth logs. Accepted as is (accounts D11). We add no purge of our own, and retention follows Supabase's defaults (on the before-leaving-beta legal review list). Sign-in records go with the account at deletion.
- *Principle 5*, add:
  > - Known exception (accounts): an account and everything tied to it are kept until the holder deletes it, never automatically. Deletion is immediate and permanent. It removes the Supabase Auth user and all account-owned data in one operation, and signs out every device. Any feature that ties data to an account must be covered by it. Google keeps its own record that the person signed in to the app, under Google's terms.
- *Principle 6*, replace "RLS denies everything, and the browser never talks to Supabase." with:
  > RLS denies everything, and the browser never talks to Supabase, except for Google sign-in (accounts). For Google sign-in, our server starts a PKCE flow and redirects the browser through Supabase Auth's authorize endpoint and Google's consent page, back to our callback, which completes the sign-in. Password sign-in is posted to our server, which calls Supabase Auth. The browser then holds Supabase sign-in cookies (httpOnly, sent only to the account area). The browser never runs Supabase JS, has no Supabase key and makes no Supabase data calls. Sessions, participants, swipes, picks, pools, `llm_calls` and any account-owned tables stay server-only.

  and in "The browser never talks to Google", add: "(except Google's sign-in consent page, accounts)".
- *Stack*, replace "**Supabase Postgres** (no Supabase Auth)" with:
  > **Supabase Postgres**, plus **Supabase Auth** for accounts only, used from the server through `@supabase/ssr` (accounts spec): Google sign-in, and email and password for owner-created accounts. Public sign-up by email and every other method are off, no custom email sender is configured, and the app sends no email.

  and add under it:
  > `SUPABASE_PUBLISHABLE_KEY` is server-only, read only by the sign-in client. It is set in Vercel Production and `.env.local` (documented in `.env.example`, placeholder in `ci.yml`). It is never in Preview (sign-in is off there), cloud env or `NEXT_PUBLIC_*`, and never sent to the browser. The Google OAuth app is in Google's "Testing" mode (testers added by hand, up to 100) until the Privacy Policy exists. Tester password accounts are created and reset by the owner in the Supabase dashboard.
- *Out of scope* line: replace "accounts" with "account features beyond Google and owner-created password sign-in, sign-out, the account page and deletion (accounts spec); Apple sign-in; any email sent by the app". Add Google sign-in (via Supabase Auth) to the list of allowed live APIs.
- Core-loop R18 ("no account") is superseded for account holders only; add a history line to `core-loop/spec.md`.

**Beta gate: Terms, Privacy and legal points** (D6, D9)
- "Leaving beta" means the D28 public launch: sharing beyond the owner's personal testers. Principle 5 already blocks it until Terms of Use and Privacy Policy pages exist (real-places launch blocker).
- Accounts may merge and run in production for personal testers. Before leaving beta, the Terms/Privacy pages must also cover accounts: email and name (from Google or set by the owner), Supabase Auth as the host, what Supabase records, the sign-in cookies, no automatic deletion, and how to delete. This spec writes no policy text.
- Google's OAuth consent screen asks for a privacy policy link before an app is published to all Google users. Until then, the OAuth app stays in Google's "Testing" mode, limited to test users added by hand, up to 100 (D13, R41). That fits the D28 gate.
- **Before leaving beta:** publish the OAuth app to all Google users once the Privacy Policy exists.
- **Before leaving beta:** revisit the consent page naming `<project>.supabase.co` instead of "Swipe it out" (D15), for example with Supabase's custom-domain add-on (paid plan, DNS setup).
- **Before leaving beta:** decide whether owner-created password accounts stay, since they exist for tester onboarding (D16). The owner knows every password-account tester's password and can sign in as them (D18); this must be resolved or disclosed.
- **Before leaving beta:** review the two auth-js limits accepted for beta: a refresh can stall the account page up to 30 seconds during a Supabase outage, and a 429 on refresh with an expired access token signs the person out (contrary to R43).
- Legal points to resolve, with a legal review, before leaving beta (no conclusions here):
  - Supabase Auth's own records (sign-in IP addresses, user agents, audit log with email, platform auth logs), kept under Supabase's default retention (D11): whether that retention and their survival after account deletion are acceptable, and how to state it.
  - Whether deletion must also reach Supabase's database backups, how long they keep data, and how to state that.
  - Whether the functional sign-in cookies need consent or only disclosure.
  - A minimum age for accounts.
  - Whether keeping accounts with no automatic deletion (D4) is acceptable as storage limitation.
  - The Privacy Policy and Terms wording.

Abuse scenarios considered:
- **Shared or borrowed device** (partner, roommate, family): the next person could open a signed-in account page and see the email and name, or delete the account.
  - Mitigations: "Sign out" and "Sign out on all devices" (R25, R26), and the account holds nothing else in this slice.
  - Deletion has only a confirmation screen (Assumption A5).
  - The browser's password manager may offer the saved tester password to the next person; that is the device owner's choice.
- **Controlling partner checking someone's activity:** the account holds no session history (R3), so there is nothing to inspect beyond email and name. #14 and later features must re-check this.
- **Identifying or locating someone:** email and name are visible only to the holder (R28). Nothing links an account to a session (R3, R4), so another participant can't learn someone's identity through a session. No location, contacts or photo is requested or stored (R8, R13).
- **Account enumeration through the password form:** every failure gives the same message and response (R18). Response time may still differ slightly between an unknown email and a wrong password inside Supabase Auth; that residual risk is accepted for beta, and the plan notes whether it is measurable.
- **Credential stuffing / password guessing:** Supabase Auth's rate limits (R39), with our own per-email limit if the plan finds they count only our server's IP. The owner sets each password, so the strength of tester passwords is in the owner's hands (Assumption A12).
- **Public sign-up through Supabase directly** (email sign-up, magic link, OTP or another provider called with the publishable key): blocked at the Supabase level (R6, Assumption A9), and checked by direct-call tests (AT8).
- **Emails as an attack or spam channel:** the app sends none (R20). Without a custom email sender, Supabase's built-in mailer can't reach testers (Assumption A10).
- **Owner knows testers' passwords:** the owner sets every password, testers can never change it (D18), and the owner can sign in as any password-account tester. In this slice that exposes only email and name, which the owner already sees in the dashboard. It matters once #14 stores interests, so #14 must account for it; it is also on the before-leaving-beta list.
- **Stolen sign-in cookie:** httpOnly (R23). It is ended by "Sign out on all devices" (R26), which takes effect immediately because of the check in R24.
- **Logout CSRF:** a third-party page linking to our callback can't sign anyone out, because the callback only touches cookies when this browser's own verifier cookie is present (R11).
- **Known limits accepted for beta** (user decision, code review; on the before-leaving-beta list):
  - During a Supabase outage, auth-js retries a token refresh for up to 30 seconds, so the account page can stall that long before showing the couldn't-check message (R43).
  - If Supabase answers 429 to a refresh while the access token has expired, auth-js deletes the stored session and the person is signed out, contrary to R43. They can sign in again.
- **Leaked Google sign-in code in logs:** the code is single-use and PKCE-bound, so it's useless without the verifier cookie. It never appears in a page URL or in our logs (R11, R36). Vercel's request logs record the callback URL, an accepted residual risk.
- **Catfishing / fake profiles, harassment, retaliation after rejection:** no profile, messaging or visibility to others exists in this slice, so there's nothing to abuse. Later features that show account data to others must assess this.
- **Losing access:** a Google account is recovered through Google (D5); someone who takes over the person's Google account also gets this account. A password account is recovered by the owner. When a Google sign-in links to a tester's password account by matching email (R15), whoever controls that Google account also gets the account.

## Acceptance tests

**Entry point and separation**
- **AT1** (R1) Given a visitor who has never signed in, When they open the landing page, Then they see an "Account" link, and the rest of the page is identical to the page a signed-in holder sees.
- **AT2** (R2, R3) Given a signed-in account holder, When they create a session, a guest joins, both swipe and see results, Then no screen mentions accounts, and no session, participant, pick, swipe or result record contains the auth user ID.
- **AT3** (R2) Given a guest with no account, When they open a session link, join and swipe, Then they are never asked to sign in and every step works as today.
- **AT4** (R3) Given a signed-in account holder, When they load a session page or post a session action, Then the browser sends no sign-in cookie to it, and the session code paths don't read the sign-in (checked by a source test).
- **AT5** (R4) Given two participants in one session, one signed in, When each views every session screen, Then no screen or response differs based on account status.

**Sign-in methods**
- **AT6** (R5) Given a signed-out visitor in production, When they open the account area, Then they see "Continue with Google" and an email-and-password form, and no sign-up link, "forgot password" link or other method.
- **AT7** (R6, R16) Given the hosted and local Supabase Auth config, When each of these is called directly with the project's publishable key, Then each fails and no user is created: email-and-password sign-up, magic link, email OTP (including with "create user" on), phone, anonymous sign-in, and another OAuth provider.
- **AT8** (R6, R16) Given the same config, When the owner adds a user with email and password in the Supabase dashboard (marked confirmed), Then the user is created and can sign in with that password; and a first Google sign-in by a listed tester still creates an account.

**Signing in with Google**
- **AT9** (R7, R9, R10, R28) Given a signed-out visitor, When they choose "Continue with Google" and approve on Google's consent page, Then they return to the account page signed in, an account exists, and the page shows their Google email, name and today's date as the created date.
- **AT10** (R7) Given an existing Google holder signed out on a second browser, When they continue with the same Google account, Then they reach the same account (same created date) and no second account is created.
- **AT11** (R8) Given the redirect to Google, When its URL is inspected, Then the requested scopes are exactly `openid`, `email` and `profile`.
- **AT12** (R9) Given a full Google sign-in, When the browser's network requests and loaded scripts are inspected, Then the browser only navigates to our origin, Supabase Auth's authorize endpoint, Supabase Auth's own callback (`/auth/v1/callback`) and Google's sign-in pages; no Supabase JS is loaded; and no Supabase key appears in any page, script or request the browser makes.
- **AT13** (R10, R12) Given a visitor who cancels or denies on Google's consent page, When they return, Then they see the generic failure message on the account page, are signed out, and no account exists.
- **AT13a** (R10, R12) Given Google approved and Supabase Auth's callback created the user, When our completion step fails (simulated failed code exchange), Then the person sees the generic failure and is signed out, nothing is written to our tables, and no delete is attempted. When they then sign in with Google successfully, Then they reach that same account (same created date) and no second account exists.
- **AT14** (R11) Given a successful Google sign-in and a failed one with an error from Google, When the browser's final URL, page HTML, server logs and analytics payloads are inspected, Then the final URL is the account page with no query string, and the code and error text appear nowhere.
- **AT15** (R12) Given each failure (reused code, expired code, missing verifier cookie, verifier from another browser, Supabase Auth unreachable, rate limited), When the callback runs, Then the same generic message shows and the person is signed out.
- **AT16** (R13) Given a Google account with a profile photo, When it signs in for the first time and again later, Then after each sign-in the stored user and identity profile data contain no picture or avatar field, and no page shows a photo.
- **AT17** (R14) Given a completed Google sign-in, When the database and server state are inspected, Then no Google access or refresh token is stored.
- **AT18** (R15) Given a password account the owner created for `tester@example.com`, When a listed tester signs in with a Google account whose verified email is `tester@example.com`, Then they reach the same account (same created date), and only one auth user has that email.

**Signing in with email and password**
- **AT19** (R16, R17, R28) Given an owner-created password account with no name, When the tester enters the right email and password and submits, Then they are on the account page, signed in, seeing their email, "No name" and the created date; and the request went to our own origin only.
- **AT20** (R17) Given the password form, When the page source, loaded scripts and network requests are inspected, Then the form posts to our origin with the method POST, no Supabase JS or key is present, and the email and password are not in any URL, before or after submit.
- **AT21** (R18) Given an owner-created account, When sign-in is tried with a wrong password, an unknown email, the email of a Google-only account, an empty password, a malformed email and while rate limited, Then each shows the same message "That email and password didn't work.", the responses are identical apart from timing, the password field is empty, and the person is signed out.
- **AT22** (R18) Given the response to a wrong-password attempt on an existing email and to an unknown email, When their bodies, status codes and headers are compared, Then nothing distinguishes them.
- **AT23** (R19, R36) Given password sign-ins that succeed and fail, When server logs, error messages, analytics payloads, URLs and our database tables are inspected, Then neither the email nor the password appears in any of them, and the password is never in the returned page.
- **AT24** (R20) Given the account area and the Supabase Auth config, When they are inspected, Then the app offers no "forgot password", magic link, one-time code or confirmation flow, no custom email sender is configured, and the form shows "Forgot your password? Ask the person who set up your account."
- **AT25** (R21) Given a signed-in password holder, When they view the account page, Then there is no option to change the password, email or name.
- **AT26** (R16) Given a tester whose password the owner reset in the dashboard, When they sign in with the old password, Then it fails with the generic message; and with the new one, Then it succeeds.

**Staying signed in and signing out**
- **AT27** (R22) Given a holder of each kind who signed in, When they return 60 days later on the same browser without signing out, Then they are still signed in (the token is refreshed). (Long-running manual check. Backed by automated checks that the sign-in cookies have the ~400-day browser lifetime and that Supabase Auth has no session time-box or inactivity timeout configured.)
- **AT28** (R23) Given a signed-in browser (each kind), When the cookies are inspected, Then every sign-in cookie is httpOnly, Secure (production), SameSite=Lax and scoped to the account area, and `document.cookie` shows none of them.
- **AT29** (R25) Given a signed-in holder, When they choose "Sign out" and the old cookie values are then replayed, Then the account page shows them signed out.
- **AT29a** (R42) Given a signed-in holder, When they choose "Sign out" or "Sign out on all devices" and Supabase Auth fails (simulated), Then they see "Couldn't sign out. Please try again.", their sign-in cookies are unchanged, and the account page still shows them signed in; When they retry after Supabase recovers, Then sign-out succeeds.
- **AT29b** (R43, R24) Given a signed-in holder, When they load the account page while Supabase Auth is unreachable (simulated network error or 5xx), Then they see "Couldn't load your account right now. Please try again." with a retry, not the signed-out view, and their sign-in cookies are unchanged; When they retry after Supabase recovers, Then the signed-in account page shows. Given a revoked or expired sign-in (e.g. after "Sign out on all devices" elsewhere), When they load the page, Then the signed-out view shows.
- **AT30** (R26, R24) Given a holder signed in on browser A with Google and on browser B with a password (the same account, R15), When they choose "Sign out on all devices" on A, Then A is signed out, and B's next account page load shows it signed out, even though B's access token hasn't expired.

**Account page**
- **AT31** (R28) Given a signed-in Google holder, When they open the account page, Then it shows only email, name and created date; Given Google gave no name, Then it shows "No name".
- **AT32** (R28) Given a Google holder who changed their name at Google, When they next sign in with Google, Then the account page shows the new name.
- **AT33** (R27) Given the account page, When its response headers are inspected, Then it is private and not storable; and after signing out, pressing Back doesn't show the email or name.

**Deleting the account**
- **AT34** (R29, R30, R31, R32) Given a Google holder signed in on browsers A and B, When on A they choose "Delete account" and confirm, Then four things happen: the Supabase Auth user, its identity and all its sign-ins are gone; A shows the deletion confirmation with the Google connections note; and B's next request is signed out.
- **AT35** (R29, R30, R31, R32) Given an owner-created password holder signed in on two browsers, When they delete their account, Then the auth user (with its password hash) and all sign-ins are gone, both browsers are signed out, and signing in again with that email and password fails with the generic message.
- **AT36** (R29) Given the confirmation screen, When the holder chooses "Keep my account", Then nothing is deleted.
- **AT37** (R32) Given a deleted Google account, When the same person continues with Google again, Then a new account is created with today's created date and nothing from the old one.
- **AT38** (R30, R33) Given a test table that ties a record to an auth user, When the account is deleted, Then that record is gone too. Given the deletion fails (simulated Supabase Auth error), Then the user and record remain, the holder stays signed in, and they see "We couldn't delete your account. Nothing was removed. Please try again."
- **AT39** (R30, R2) Given a holder who is also a participant in an active session, When they delete their account, Then the session, their participation and their swipes are unaffected.
- **AT40** (R34) Given an account with no sign-in for 400 days, When the daily cleanup runs, Then the account still exists.

**Data handling**
- **AT41** (R35) Given the browser and the publishable key, When any table or function in the `public` schema is queried directly through Supabase's data API, Then access is denied; and pgTAP confirms RLS is on with no grants for `anon`/`authenticated` on account-owned tables.
- **AT42** (R36, R37) Given every account flow, including failures, When server logs, error messages, analytics payloads, URLs and outbound requests to OpenAI and Google Places are inspected, Then none contains an auth user ID, email, name, password, code or token, and logs carry only fixed event names.
- **AT43** (R38) Given the schema, When every table outside Supabase Auth's own is inspected, Then none has an email, name or profile column, and account references are auth user IDs only.

**Limits and environments**
- **AT44** (R39) Given Supabase Auth's sign-in limit is reached for one person's IP, When that person tries again (Google or password), Then the generic failure shows, and a second person on another IP can still sign in. The plan records the hosted limit values. If the plan adds our own per-email limit: Given 10 failed password sign-ins for one email within 15 minutes, When the 11th is tried, even with the right password, Then it fails with the generic message; and 15 minutes after the first failure it works again.
- **AT45** (R40) Given a Vercel preview deployment, When a visitor opens the account area, Then they see "Sign-in isn't available on preview builds.", no sign-in option is shown, and no request goes to Supabase Auth or Google.
- **AT46** (R41, R12) Given the OAuth app in Testing mode, When a Google account that is not on the test-user list tries to sign in, Then either Google shows its own "access blocked" page (and never returns to our callback), or our account page shows the generic failure; either way, no account is created. When a listed tester signs in, Then it succeeds. (Manual check on production after merge (D14), together with AT8, AT9, AT10, AT11, AT13, AT16, AT18, AT19, AT27, AT34 and AT35 run against the real services.)

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1  | AT1 |
| R2  | AT2, AT3, AT39 |
| R3  | AT2, AT4 |
| R4  | AT5 |
| R5  | AT6 |
| R6  | AT7, AT8 |
| R7  | AT9, AT10 |
| R8  | AT11 |
| R9  | AT9, AT12 |
| R10 | AT9, AT13, AT13a |
| R11 | AT14 |
| R12 | AT13, AT13a, AT15, AT44, AT46 |
| R13 | AT16 |
| R14 | AT17 |
| R15 | AT18, AT30 |
| R16 | AT7, AT8, AT19, AT26 |
| R17 | AT19, AT20 |
| R18 | AT21, AT22, AT44 |
| R19 | AT23 |
| R20 | AT24 |
| R21 | AT25 |
| R22 | AT27 |
| R23 | AT28 |
| R24 | AT30 |
| R25 | AT29 |
| R26 | AT30 |
| R27 | AT33 |
| R28 | AT9, AT19, AT31, AT32 |
| R29 | AT34, AT35, AT36 |
| R30 | AT34, AT35, AT38, AT39 |
| R31 | AT34, AT35 |
| R32 | AT34, AT35, AT37 |
| R33 | AT38 |
| R34 | AT40 |
| R35 | AT41 |
| R36 | AT23, AT42 |
| R37 | AT42 |
| R38 | AT43 |
| R39 | AT44 |
| R40 | AT45 |
| R41 | AT46 |
| R42 | AT29a |
| R43 | AT29b |

## UI and design
- **Design snapshot refresh before building** (user decision, 2026-11-22). Two components the current snapshot in `.claude/features/design-system/reference/` doesn't have:
  - a **Google sign-in button** that follows Google's sign-in branding rules, with the G logo self-hosted (never loaded from Google, principle 6);
  - a **danger variant of the Button** for "Delete account" (account page and confirmation screen).
- Per CLAUDE.md, the refreshed snapshot is committed in the PR that uses it, and any new colour comes from a token.
- Everything else uses existing components (`PrimaryButton`, `SecondaryButton`, `ScreenHeader`, `TextInput`).

## Proposed copy
- Account area, signed out:
  - Title: "Your account".
  - Body: "Optional. Save things for next time. We keep your email and name, nothing else, and never link them to your sessions."
  - Button: "Continue with Google" (following Google's sign-in button branding rules).
  - Divider: "or".
  - Fields: "Email", "Password". Button: "Sign in".
  - Hint under the form: "Forgot your password? Ask the person who set up your account."
  - Link back: "Back to start".
- Generic Google sign-in failure: "Sign-in didn't work. Please try again."
- Generic password sign-in failure: "That email and password didn't work."
- Sign-out failure (here or on all devices): "Couldn't sign out. Please try again."
- Account page can't be checked (Supabase Auth unreachable): "Couldn't load your account right now. Please try again." Button: "Try again".
- Preview builds: "Sign-in isn't available on preview builds."
- Account page:
  - Title: "Your account".
  - Rows: "Email", "Name", "Account created". Empty name: "No name".
  - Google accounts note: "Your email and name come from Google. Change them there, and we'll update them next time you sign in with Google."
  - Password accounts note: "Your password was set by the person who set up your account. Ask them if you need it reset."
  - Buttons: "Sign out", "Sign out on all devices", "Delete account" (danger).
- Delete confirmation screen:
  - Title: "Delete your account?"
  - Body: "This permanently deletes your account and everything saved in it, and signs you out on every device. It can't be undone. Sessions you're in aren't affected."
  - Buttons: "Delete account" (danger), "Keep my account".
- After deletion: "Your account is deleted. We no longer have your email or name." For Google accounts, add: "The app may still be listed under third-party connections in your Google Account; you can remove it there."
- Deletion failure: "We couldn't delete your account. Nothing was removed. Please try again."

## Assumptions
- **A1:** The landing page always shows the same "Account" link, whatever the sign-in state, so it stays static and doesn't read the sign-in. The account area shows the signed-in or signed-out state.
- **A2:** All account routes live under one account path, and the sign-in cookies are scoped to that path, so the browser never sends them to session links. This covers Google start, callback, password sign-in, account page, sign-out and delete. Token refresh happens only on account routes, with no site-wide request hook. #14 revisits this.
- **A3:** The photo is stripped where Supabase Auth stores Google's profile data (the user's metadata and the Google identity's data), on insert and on every update. Supabase rewrites these fields from Google on each sign-in. The plan confirms the exact field names (`avatar_url`, `picture`) and that a trigger on Supabase's auth tables is supported on the hosted project.
- **A4:** "Until they sign out" (D7) is bounded only by the browser's own cookie limit: about 400 days in current browsers, refreshed whenever the person visits the account area. We add no limit of our own.
- **A5:** Deletion needs only the confirmation screen, not a second sign-in, because the account holds only email and name in this slice. #14 may revisit this when the account holds more.
- **A6:** The server uses the existing `NEXT_PUBLIC_SUPABASE_URL` for the project URL, read only by server code, and `SUPABASE_PUBLISHABLE_KEY` (D12) as the sign-in client's key.
- **A7:** (Superseded by D18: "Change password" is never offered.) Note for any future reversal: with Supabase's "secure password change" off (this repo's config: `secure_password_change = false`), a signed-in browser could change the password without the current one, so any such flow would have to re-check the current password first.
- **A8:** Supabase Auth links a Google sign-in to an existing user with the same verified email (automatic identity linking), and owner-created password users count as verified because the owner marks them confirmed. The plan verifies this. If linking doesn't happen, a Google sign-in with a tester's email must fail with the generic message rather than create a duplicate account.
- **A9:** How public email sign-up is blocked while Google sign-up stays on. Findings from this repo's Supabase CLI config (v3.1.0):
  - `[auth] enable_signup = false` blocks all new users, Google included.
  - `[auth.email] enabled = false` also blocks password sign-in.
  - There is no separate "email sign-up" switch in that config.

  The recommended route, for the plan to verify on hosted Supabase, is the `before_user_created` Auth Hook (`[auth.hook.before_user_created]`, a Postgres function). It rejects any new user whose provider is `email` when the request is a public sign-up, and lets through Google users and users the owner adds in the dashboard (admin API). The plan must also check whether the hosted dashboard has a per-provider sign-up switch, which would replace the hook. If neither works, see Open question 1.
- **A10:** No custom email sender (SMTP) is configured, and the email-confirmation setting stays off (this repo's config: `enable_confirmations = false`). Supabase Auth can't switch off its recovery, magic-link and OTP endpoints separately from password sign-in. Per Supabase's docs, its built-in mailer delivers only to the project's team-member addresses and is heavily rate limited, so testers can never receive a Supabase email. The plan verifies this. The owner's own address could receive one if those endpoints were called directly; that is accepted.
- **A11:** If Supabase's rate limits turn out to count our server's IP rather than each person's, our fallback limit is 10 failed password sign-ins per email per 15 minutes. It is keyed by a hash of the email (not stored in clear). An attempt that fails because Supabase can't be reached is not counted. Expired rows are purged on every password attempt and by the daily cleanup, so a row can remain up to about a day.
- **A12:** The owner picks tester passwords of at least 12 random characters and sends them through a private channel. The plan sets Supabase's minimum password length to 12 where the setting applies to dashboard-created users.

## Open questions
1. **Conditional, ask only if the plan finds both routes in A9 unworkable** (the `before_user_created` hook and a hosted per-provider sign-up switch). Question: how to block public email sign-up while keeping Google sign-up and owner-created users?
   - (a) **Recommended:** turn off all new sign-ups. The owner creates every account in the dashboard, Google testers included (by email, with no password). A Google sign-in then links to the pre-created account by matching email (A8). This fits Testing mode, where Google testers are already added by hand.
   - (b) Keep sign-ups on and have the hook allow email users only from an owner-kept list of tester emails. This stores tester emails in our own tables, against D3.
   - (c) Drop password sign-in and onboard testers through Google Testing mode only.

## History
- 2026-11-22 draft written (issue #7, scoped as the identity foundation for #14): passkeys, no Supabase Auth.
- 2026-11-22 revised after the user's answers (D1–D10): Google sign-in only via Supabase Auth and `@supabase/ssr` with a server-run PKCE flow; email and name kept, photo stripped; no automatic deletion; signed in until sign-out; no sign-up cap (Supabase rate limits); no data export; Terms/Privacy and legal points moved to the pre-beta (D28) gate. Passkey requirements removed. New open questions 1–5.
- 2026-11-22 revised after the user's answers to questions 1–5 (D11–D15): Supabase Auth's own records accepted as is (no purge code; retention on the pre-beta legal list); `SUPABASE_PUBLISHABLE_KEY` server-only approved; Google OAuth app in Testing mode for beta; sign-in off on previews, checked on production after merge; `<project>.supabase.co` consent name accepted for beta.
- 2026-11-22 user decision D16–D17: email-and-password sign-in alongside Google for tester onboarding, accounts created by the owner only in the Supabase dashboard, public email sign-up disabled, no email sending (no confirmation, forgot password or magic links), one generic password error, password never logged. PM choice: no "Change password" in this slice (A7). Requirements renumbered R1–R41, acceptance tests AT1–AT46. New open questions 1–2.
- 2026-11-22 user decision D18: "Change password" is never offered; only the owner resets passwords. Consequence recorded: the owner knows every password-account tester's password and can sign in as them; #14 must account for it, and it is on the before-leaving-beta list. Open question 2 removed; open question 1 marked conditional.
- 2026-11-22 spec approved by the user.
- 2026-11-22 planning amendments (user decisions; spec stays approved):
  - R10 amended: Supabase creates the Google user at its own callback, so a failed completion after Google approval can leave a never-signed-in account that the next sign-in reaches; no compensating delete. AT13a, data table row and privacy note added.
  - R42 added: a failed sign-out keeps the person signed in and shows "Couldn't sign out. Please try again." (AT29a).
  - AT12: Supabase's `/auth/v1/callback` added to the allowed browser destinations.
  - AT46: Google's own "access blocked" page or our generic failure; no account either way.
  - AT27 marked as a long-running manual check, backed by the ~400-day cookie lifetime and no Supabase session timeout.
  - Password-attempt rows: purged on every attempt and by the daily cleanup, so up to about a day (R39, A11, data table).
  - UI and design section added: design snapshot refresh (Google sign-in button with self-hosted G logo, danger Button variant) before building; noted in Depends on.
- 2026-11-22 user decision (planning gap in R42): R43 added. When Supabase Auth can't be reached on the account page, it shows "Couldn't load your account right now. Please try again." with a retry and leaves cookies untouched; never signed-out while cookies can't be checked; invalid, expired or revoked sign-ins still show signed-out (AT29b).
- 2026-11-22 code review fixes (`feat/accounts`, fc6afaa..394b61d; spec stays building):
  - User decision: R18 stays; every failed password sign-in, Supabase unreachable included, shows the one message. Unreachable attempts no longer count toward the per-email limit (R39, A11).
  - R11: the Google failure notice is cleared once shown; the callback signs out or clears cookies only when this browser's PKCE verifier cookie is present (logout-CSRF fix); Google sign-in on a non-canonical production host first redirects to the canonical `/account`.
  - R32: "Your account is deleted." is a 30-second server-read notice that survives the action's re-render and shows once more if `/account` is reopened within 30 s.
  - User decision: two auth-js limits accepted for beta and added to the risks and before-leaving-beta notes: up to 30 s stall on refresh during a Supabase outage; a 429 on refresh with an expired access token signs the person out, contrary to R43.
- 2026-11-26 amended by bottom-nav D7: the landing page's "Account" link (R1, A1, AT1) is replaced by the bottom nav's "My account" tab; the static-landing check in `accounts-separation.test.ts` now checks the landing page renders the nav and has no separate link.
- 2026-11-27 R2 and R3 amended by my-plans: session screens offer Save to My Plans; a saved plan references a participant while the session exists; the sign-in subtitle changes.
- 2026-11-28 group-profiles: friend and group profiles are account-owned data (`account_profiles`, deleted with the account, R33).
- 2026-11-28 R2 noted by group-profiles: a solo session can also be started from Friends & groups; the session itself is unchanged.
