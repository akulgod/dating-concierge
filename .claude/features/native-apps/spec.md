# Native apps: iPhone and Android wrappers for the live site

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: native-apps
Build order: new
Depends on: every shipped web feature (the apps show the live site); core-loop (session links `/s/<code>`, the `p_<sessionId>` cookie on path `/s/<code>`); live-match (the "It's a match!" pop-up); share controls and `NudgeButton` (Web Share, clipboard fallback); shared-link-profiles (friend links `/f/<code>`, no cookie); accounts (Google and password sign-in, the `acct*` cookies on path `/account`, deletion, `canonicalAccountUrl`); my-plans ("Save to My Plans", Open here); bottom-nav and desktop-shell (the nav, `NAV_ITEMS`); real-places (Google links with no referrer, attribution); principle 5's D28 public-launch gate.

## Decisions (owner, 2026-12-12, given with the request)
- **D1 Thin wrappers that load the live site.** One iPhone app and one Android app, each a native shell around a web view that loads the hosted site. No rewrite and no bundled copy of the pages: every web deploy reaches both apps at their next page load, with no store release. The wrapper tool is expected to be Capacitor; the plan confirms it.
- **D2 Native extras for Apple's minimum-functionality rule (App Review guideline 4.2):** session links and friend links open in the app (Universal Links on iPhone, App Links on Android, with verification files under `/.well-known/` served by the site); the system share sheet for sharing links; haptics on swipe and match; an app icon and a splash screen. No push notifications.
- **D3 No accounts in the iPhone app at first.** Offering Google sign-in there would require Sign in with Apple (guideline 4.8), which is a later, separate spec. Sessions and friend links never need an account. The Android app keeps accounts; its Google sign-in runs in the system browser (Custom Tabs), never in the app's web view, and returns to the app.
- **D4 Hosting stays Vercel + Supabase.** A custom domain is recommended before publishing, because the apps and the link-verification files are tied to a domain. Choosing and buying it is the owner's step.
- **D5 Builds in GitHub Actions** (a macOS runner for iPhone, so the owner needs no Mac), uploading to TestFlight and Google Play internal testing. Signing keys live as GitHub repository secrets created by the owner.
- **D6 Store listings count as public launch (D28).** Until the Terms of Use and Privacy Policy pages exist, the apps go to invited testers only. Public store submission is a later step, gated on those pages; the store privacy labels (Apple) and Data safety form (Google) must match CLAUDE.md's principles.

## Summary
An iPhone app and an Android app, both called "Swipe it out", that show the live website full-screen in an app. A session or friend link tapped in a chat opens straight in the app, sharing uses the phone's own share sheet, and the phone gives a small tap of haptic feedback on each swipe and on a match. Nothing about sessions changes, and the website in a normal browser looks and behaves exactly as today. The iPhone app hides everything that needs an account; the Android app keeps accounts and runs Google sign-in in the system browser. The first release goes only to testers the owner invites (TestFlight, Play internal testing), because store listings are public launch under D28.

This request holds four features. v1 is the tester apps above. Public store submission, Sign in with Apple, a smart "open in app" banner and push notifications are under *Later*.

## Problem & users
- **Creator and guests on a phone:** today they open the link in whatever browser their chat app picks (often an in-app browser of the chat app). A seat cookie set in that in-app browser can be lost when they open the link again elsewhere. An installed app gives them one stable place for their sessions, with the phone's share sheet and feedback.
- **Friend (link holder):** opens a friend link with no account. In the app it opens the same page.
- **Visitor:** someone with a link who hasn't joined. Same screens as today.
- **Account holder on Android:** keeps My Plans, Friends & groups, My interests and the account page in the app.
- **Account holder on iPhone:** uses accounts in Safari as today; the iPhone app shows no account features in v1.
- **Owner:** knows nothing about app development. Claude builds the apps; the owner does the steps only a person can do (developer accounts, fees, keys, testers, phone checks). They're listed in plain words in *Owner checklist*.

## Scope
**In scope (v1)**
- An iPhone app and an Android app that load the live site, with app icon, splash screen, offline screen and the Android back button.
- Session links and friend links opening in the app; the two verification files served by the site.
- The system share sheet wherever the site offers sharing a link.
- Haptics on swipe, the live match pop-up and the results reveal.
- A fixed app marker so the site knows it runs in the iPhone or Android app (Q3).
- iPhone app: no account features (nav tabs, "My Plans" link, "Save to My Plans", account pages).
- Android app: Google sign-in in the system browser and back into the app (Q1); password sign-in in the app.
- A "this plan may be open in your browser" route out of the app for people who joined in a browser (Q2).
- Build workflows in GitHub Actions on manual trigger, uploading to TestFlight and Play internal testing.
- Tester-only distribution.

**Out of scope** (this feature)
- Any change to session rules, views, matching, results, setup or real places. The app shows the same site.
- Any change to the website seen in a normal browser, other than the two verification files.
- Push notifications, notification permission, badges (out of scope in CLAUDE.md).
- Sign in with Apple and any account feature in the iPhone app.
- Public store listings, public TestFlight links, open or closed Play testing tracks, store screenshots and descriptions.
- An offline mode, cached pages or a service worker.
- Location, camera, contacts, microphone, photos or any other phone permission.
- Native analytics, crash reporting, ads or attribution tools.
- In-app purchases or payments.
- A "Get the app" banner or install prompt on the website.
- Tablets and iPad layouts beyond what the website already does (the iPhone app may run on iPad in iPhone compatibility mode; **Assumption A1:** the iPhone app is iPhone-only, no iPad-specific build).
- Widgets, app shortcuts, home-screen quick actions, Siri, watch apps.

**Later**
- Public store submission (App Store and Google Play production), once the D28 launch blockers are fixed: store listings, privacy labels, Data safety form, age rating, support URL. Needs its own spec.
- Sign in with Apple and account features in the iPhone app (separate spec, D3).
- A smart "Open in app" banner on the website.
- Moving a seat between the browser and the app without an account (today only My Plans "Open here" moves seats).
- Push notifications (would need CLAUDE.md to change first).

## User stories
- As a guest, I want a session link from a chat to open in the app so that my seat stays in one place.
- As a creator, I want to share the link with my phone's share sheet so that I can send it to any chat app.
- As a swiper, I want a small tap of feedback on each swipe and a stronger one on a match so that swiping feels physical.
- As a friend, I want a friend link to open in the app, or in the browser if I don't have it, and work the same either way.
- As an Android account holder, I want to sign in with Google in the app and land back in the app signed in.
- As the owner, I want builds made and uploaded for me so that I only have to create accounts, add testers and test on my phones.

## Requirements

### The apps
- **R1** There must be an iPhone app and an Android app, each named "Swipe it out" on the home screen. Opening either shows the live site's landing page full-screen, loaded from the hosted site at that moment. The apps contain no copy of the site's pages: a web deploy changes what the apps show at their next page load, with no app update.
- **R2** The app must show only pages from the site's own domain inside the app. A link to any other site (Google Maps, a photo author's page, Google's consent page, anything else) must open outside the app, in the system browser or the matching app, with no referrer. A page from another domain must never load inside the app.
- **R3** The apps' own native code must contain no analytics, crash-reporting, advertising, tracking or attribution software, and must make no network request of its own other than loading the site. The apps must request no phone permission beyond internet access (and, on Android, vibration for haptics), and must never show Apple's tracking prompt.
- **R4** The Android app must opt out of the web view's usage and crash reporting to Google and must turn off the web view's Safe Browsing checks (**Assumption A2**, Q6).
- **R5** When the site can't be reached (no connection, airplane mode, the site down), the app must show its own screen with the proposed copy and a "Try again" button that reloads the page the person was trying to open. It must never show a cached or stale page. When the site answers with an error page, the app shows that page as the browser would.
- **R6** On Android, the system Back button must go back one page in the app's page history, and close the app from the first page. On iPhone, the edge-swipe Back gesture must be off, so a swipe on a card never navigates away.
- **R7** Each app must have an icon and a splash screen in the Tide look (Q5). The splash follows the phone's light or dark setting, and stays until the first page has drawn or 10 seconds have passed, whichever comes first; after 10 seconds without a page the offline screen of R5 shows.
- **R8** Anything the site does only in the app (share sheet, haptics, hiding account features) must be decided at run time from what the app reports it supports. In a normal browser, or an app version that lacks a capability, the site must behave exactly as it does in a browser today. A new web deploy must never break an older installed app.
- **R9** The website in a normal browser (phone or desktop) must look and behave exactly as today, apart from the two verification files in R11. No install banner, no app prompt.

### Links open in the app
- **R10** On a phone with the app installed, tapping a link of the exact form `https://<site domain>/s/<code>` or `https://<site domain>/f/<code>` in another app (chat, email, notes, browser) must open that page in the app. No other address opens the app: not `/`, `/account…`, or anything under a session or friend link (`/s/<code>/open`, `/s/<code>/photo/…`, `/s/<code>/card/…`). Without the app installed, the link opens in the browser as today.
- **R11** The site must serve the iPhone verification file at `/.well-known/apple-app-site-association` and the Android one at `/.well-known/assetlinks.json`. They contain only the app identifiers, the Android signing certificate fingerprint and the two path patterns of R10; they set no cookie and read no cookie, and are the same for every request.
- **R12** A link the app shares or copies must be the same public `https://` link the browser would share (same domain, same path), never an app-only or custom-scheme link, so it works for people without the app.
- **R13** Seats are kept per app and per browser, as today per browser: a seat taken in the app isn't seen by the phone's browser, and the reverse. On a session link's join screen and its full screen, the app must show a secondary "Joined in your browser? Open it there" action that opens the same link in the phone's default browser, not in the app (Q2). Pressing it changes nothing in the session.

### Share sheet and haptics
- **R14** In the app, every button that shares a link today (share controls on the share and Friends & groups screens, the nudge button on the done and places waiting screens, the friend link share) must open the phone's own share sheet with the same text and link the browser would share. Closing the sheet without choosing does nothing and shows nothing. If the share sheet can't open, the existing copy-to-clipboard fallback and its messages apply. Nothing about a share is logged.
- **R15** In the app, the phone must give a light haptic tap when a Like or a Pass is recorded on the swipe screen, and a stronger success haptic when the "It's a match!" pop-up appears and when the results screen first shows at least one match. Haptics follow the phone's own system haptics and vibration setting, and there are none in a normal browser.
- **R16** Haptics must never fire for anything the person's screen doesn't show at that moment: not for others joining, finishing or picking, not for poll updates, and not for a match the person hasn't been shown.

### How the site knows it's the app
- **R17** The site may learn that a request or page comes from the iPhone app or the Android app only through one fixed marker that is identical for every install of that platform (Q3). The marker carries no install, device, user, version or session identifier.
- **R18** The marker must never be stored, logged by us, written to the database, put in a URL, or sent as an analytics custom event or property. It is used only to decide what the page shows.

### iPhone app: no accounts in v1
- **R19** In the iPhone app, no screen may show or offer sign-in, the account area, My Plans, Friends & groups, My interests, "Save to My Plans" or the landing "My Plans" link. The nav is not shown (Q4).
- **R20** In the iPhone app, opening any address under `/account` (typed, followed from a link, or from history) must show one plain screen with the proposed copy and a button to the landing page. It shows no sign-in form, no Google button and no account data, even if sign-in cookies exist in the app.
- **R21** In the iPhone app, creating, joining, swiping, results, Swipe again, the setup and friend links must work exactly as in Safari.

### Android app: accounts
- **R22** The Android app must offer every account feature the website offers today (Google and password sign-in, account page, sign-out, deletion, My Plans with Save and Open here, Friends & groups, My interests, Ask a friend), with the same screens and rules. Password sign-in happens inside the app.
- **R23** Google sign-in in the Android app must show Google's consent page in the system browser (Chrome Custom Tabs or the default browser), never in the app's web view. After the person agrees, they must return to the app signed in, on the page the existing rules choose (a pending save first, else My Plans, Friends & groups or the account page, whichever they started from).
- **R24** A Google sign-in finished in the system browser must complete only in the same app install that started it, only once, and only within 60 seconds of Google's reply (Q1). Otherwise, and when the person closes the browser tab without finishing, the app shows the account page signed out with the existing "Google sign-in didn't work" notice where it applies, and nobody is signed in in the app. The browser itself must not stay signed in to the account from that flow.
- **R25** In both apps, the session cookie must keep path `/s/<code>`, httpOnly and its current lifetime, and the account cookies path `/account`, httpOnly and SameSite=Lax, exactly as in a browser. Sign-out and Delete account in the Android app sign out the app, and deletion removes everything as it does today.

### Distribution and builds
- **R26** Until the D28 launch blockers are fixed, the apps may reach only testers the owner invites by email: TestFlight with email invitations and Google Play internal testing, up to 100 testers per platform. There must be no public store listing, no public TestFlight link and no Play open or closed testing track with a public opt-in link.
- **R27** Building and uploading must run in GitHub Actions only when started by hand (never on every push), and produce a signed iPhone build uploaded to TestFlight and a signed Android build uploaded to Play internal testing. Signing keys and store credentials exist only as GitHub repository secrets; they never appear in the repository, a build log or a build output.
- **R28** An app build must never change the website or the database, and a website deploy must never need an app build, unless the native shell itself changes (icon, splash, link patterns, native capabilities).

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Session seat cookie `p_<sessionId>` | Joining or creating in the app | Our server, by hash, as today | In the app's own web storage, its current lifetime; deleted with the app or the app's data. Separate from the browser's cookies. |
| Account cookies `acct*` (Android only) | Signing in in the app | Our server and Supabase Auth, as today | As today; deleted on sign-out, deletion, or with the app's data. |
| App marker (Q3) | Every app request or page | Our server, only to decide what to render; Vercel's request handling as part of the request | Not stored or logged by us (R18). Vercel and Vercel Web Analytics may see it as part of the user agent, as they see any browser's. |
| Sign-in hand-back code (Android, Q1) | Our server, after Google sign-in in the system browser | Nobody; stored hashed | Deleted on use, or by the daily cleanup once past 60 seconds. |
| Verification files | The site | Anyone (public by design: app IDs, signing fingerprint, path patterns) | Static. |
| Testers' email addresses | Owner, typed into App Store Connect and Play Console | Owner, Apple, Google | Held by Apple and Google under their terms; never in our repo or database. |
| Install, device, crash and usage statistics | Apple (TestFlight, App Store Connect) and Google (Play Console, Android vitals) | Owner, in the consoles | Apple's and Google's terms; we add nothing and export nothing. |
| TestFlight feedback (screenshot and comment a tester chooses to send) | Testers, by their choice | Owner | Apple's terms. A screenshot can show what was on the tester's screen, e.g. a session's occasion or matches. |
| Owner's developer identity (legal name, contact email; for Google, possibly address) | Owner, at enrolment | Apple, Google; testers see the developer name; the public would at public launch | Apple's and Google's terms. |
| Signing keys and store credentials | Owner | GitHub repository secrets only | Until the owner rotates or deletes them. |

No new personal data about participants, friends or account holders is collected, stored or shown by us.

## Privacy & safety review
1. **No personal data:** complies. The apps add no names, email, phone, location or accounts to what the site already handles. No permissions beyond internet and vibration (R3), no native analytics or SDKs (R3). The app marker is the same for every install and is never stored or logged (R17, R18). Every sub-exception of principle 1 (preferences free text, llm-call-log, real-places area, area autocomplete, real-places free text and query, places-call-log, accounts, my-plans, group-profiles, shared-link-profiles, Supabase Auth records) is unchanged: the app sends the same requests as a browser. On iPhone the accounts, my-plans and group-profiles exceptions don't apply at all in v1 (R19, R20). The Android sign-in hand-back adds one short-lived hashed code (Q1), which is new account-flow data and must be added to the accounts exception. The developer accounts expose the **owner's** legal name to testers (and to the public at public launch); flagged in *Owner checklist*.
2. **Nobody sees anyone else's individual swipes:** complies. Results, matches and near-misses are the site's. Haptics fire only on what the person's own screen shows (R16), so they can't reveal another person's swipe or a match before the screen does.
3. **Results only after everyone finishes:** complies. No haptic for others joining or finishing (R16). The live match haptic is the pair-only exception (a), already shown on screen.
4. **Unguessable links, fixed session size:** complies. Links are unchanged and shared as the same `https` links (R12); only the two exact path shapes open the app (R10). The verification files reveal no codes (R11). Separate cookie jars in app and browser create one new risk: a person who joined in the browser sees the join screen in the app and could take a **second seat** in a group of 3 to 6 that isn't full, which would let one person count twice toward the 70% rule. R13's "Open it there" reduces it; it doesn't remove it (Q2). Flagged.
5. **Short retention:** complies for our data. The hand-back code lives at most 60 seconds plus the daily cleanup (Q1). App cookies have the same lifetimes as browser cookies. New retention outside our control: Apple's and Google's install, crash and tester data, and testers' emails in their consoles (*Data & visibility*); these belong on the before-leaving-beta legal review list and must be in the Privacy Policy before public launch. **D28:** v1 is tester-only (R26); store listings, public TestFlight links and Play open or closed tracks are public launch and wait for the Terms and Privacy pages. The store privacy labels and Data safety form are written in the later public-submission spec from this table.
6. **Server-only data access:** complies. The web view runs the same site: no Supabase JS, no Supabase key, no Supabase data calls; the native code makes no requests of its own (R3). The browser-never-talks-to-Google rule: details, photos and avatars still come from our server; Google links open outside the app with no referrer (R2), as today. Android Google sign-in: the consent page opens in the system browser, which is still "Google's sign-in consent page" under the accounts exception (R23). Two Google contacts are specific to Android's web view and are turned off: web view usage and crash reporting, and Safe Browsing lookups (R4, Q6). Chrome Custom Tabs is Chrome, a Google product, used only for sign-in.
   - Cookies in the web views: both WKWebView (iPhone) and Android WebView honour `HttpOnly`, `Path`, `Secure` and `SameSite` like a browser, so `p_<sessionId>` stays on `/s/<code>` and `acct*` on `/account` (R25). The app's native code must never read or copy cookies. The Android sign-in flow must not copy cookies between the browser and the app (cookies can't cross jars); it uses the one-time hand-back of Q1 instead.
7. **Analytics is cookieless and URL-masked:** complies. Vercel Web Analytics runs in the web view exactly as in a browser; `maskAnalyticsUrl` still rewrites `/s/<code>` and `/f/<code>` and drops query strings and fragments, which matters for Q1 option (a), whose code travels in a fragment. No custom events or props are added; the app marker never becomes a prop (R18). Vercel may classify app traffic by user agent, as with any browser.

Other checks:
- **Web Share and clipboard in the web view:** Android WebView has no Web Share, and iPhone's may not either, so without R14 the share buttons would silently fall back to clipboard. R14 routes them to the system share sheet; the link and text are the same, nothing is logged, and the person picks the receiving app as today.
- **External links:** Google Maps and photo author links already carry `noopener noreferrer`; opened outside the app (R2), the receiving app gets only that URL, never the session link.
- **Offline:** no cached pages (R5), so no stale seat or result view is ever shown from storage.

Abuse scenarios considered:
- **Second seat in a group (counting twice):** see principle 4; R13 and Q2.
- **Login CSRF on Android** (someone sends a crafted link that signs the victim's app into the sender's account, so the victim's saved plans or friends go to the attacker): R24 binds the hand-back to the app install that started the sign-in, single use, 60 seconds.
- **Another app claiming our links:** prevented by the verification files (R11): only apps signed with our keys open them. We use no custom URL scheme, which any app could claim.
- **A link making the app show a phishing page:** the app loads only our domain (R2).
- **Stalking or locating someone:** the app requests no location or contacts (R3) and adds no identifier (R17). A phone left unlocked shows the same seats a browser would.
- **Controlling partner checking the phone:** the app keeps seats for the same 7 days as the browser; it adds no history screen. On iPhone, no account area is reachable (R19, R20).
- **Retaliation after rejection:** no haptic or screen reveals who passed (R16).
- **Tester screenshots:** a TestFlight feedback screenshot can show a session's occasion or matches to the owner; the tester chooses to send it. Accepted for beta.

## Acceptance tests
Most tests are **manual on-device checks** on a real iPhone (TestFlight build) and a real Android phone (Play internal testing build), marked *(manual)*. Tests marked *(auto)* are automated in the repo.

- **AT1** (R1) *(manual, both)* Given a tester with the app installed, When they open it, Then the landing page of the live site shows full-screen with the splash first. When a change is deployed to the website and the tester closes and reopens the app, Then the change shows without updating the app.
- **AT2** (R2) *(manual, both)* Given a places session's results with a "Google Maps" link and a photo credit link, When the tester taps each, Then it opens in the system browser or the Google Maps app, not in the app, and the opened address contains no `/s/` path. Given any page that links to another domain, When tapped, Then the app never shows that page inside itself.
- **AT3** (R2) *(auto)* Given the app's navigation rule, When asked whether to load an address on the site's domain, another domain, a lookalike domain (`<site domain>.evil.example`) or a non-`https` address, Then only the site's own `https` domain loads in the app.
- **AT4** (R3) *(auto + manual)* Given the app projects, When their dependency lists and permission declarations are checked, Then they include no analytics, crash, ads, tracking or attribution package and declare only internet (and Android vibration) permissions. *(manual)* Given a fresh install, When the tester uses the app, Then no permission prompt and no tracking prompt appears.
- **AT5** (R4) *(auto)* Given the Android app's manifest, When checked, Then the web view metrics opt-out and the Safe Browsing off settings are present.
- **AT6** (R5) *(manual, both)* Given airplane mode, When the tester opens the app, Then the offline screen shows with "Try again". When they turn airplane mode off and tap "Try again", Then the landing page loads. Given they were on a session link when the connection dropped, When "Try again" is tapped after reconnecting, Then that session page loads, not the landing page.
- **AT7** (R5) *(manual, both)* Given the app has shown a session's results before, When the tester opens the app offline, Then no earlier page is shown from storage.
- **AT8** (R6) *(manual, Android)* Given the tester went landing → setup → session, When they press Back, Then they go back one page; on the landing page Back closes the app. *(manual, iPhone)* Given the swipe screen, When the tester swipes a card from the screen's left edge to the right, Then a Like is recorded and the app does not go back a page.
- **AT9** (R7) *(manual, both)* Given the phone in light mode, then dark mode, When the app starts, Then the icon and splash are the Tide ones and the splash matches the mode. Given a site that takes over 10 seconds to answer (simulated), When the app starts, Then the offline screen replaces the splash after 10 seconds.
- **AT10** (R8) *(auto)* Given the site's capability checks, When the page runs in a normal browser or with no app capabilities reported, Then share uses Web Share or clipboard as today, no haptic call is made and account features show as today.
- **AT11** (R8, R28) *(manual)* Given the oldest installed tester build, When a website deploy that doesn't change the native shell goes live, Then every check in AT1, AT14, AT18 and AT21 still passes in that build.
- **AT12** (R9) *(auto + manual)* Given a normal browser with no app marker, When any page renders, Then the HTML is identical to before this feature (same nav, same "My Plans" link, same Save button) and no install banner appears.
- **AT13** (R10) *(manual, both)* Given the app installed, When the tester taps a session link `https://<domain>/s/<code>` in a chat app, Then the session page opens in the app. Given a friend link, Then the friend link page opens in the app. Given the app not installed, When the same links are tapped, Then they open in the browser as today.
- **AT14** (R10) *(manual, both)* Given the app installed, When the tester taps `https://<domain>/`, `https://<domain>/account` or `https://<domain>/s/<code>/open` in a chat app, Then each opens in the browser, not in the app.
- **AT15** (R11) *(auto)* Given the site, When `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` are requested with and without cookies, Then both return the same JSON every time with status 200 and type `application/json`, set no cookie, and list exactly the paths `/s/<code>` and `/f/<code>` (no subpaths) and our app identifiers and fingerprint.
- **AT16** (R12, R14) *(manual, both)* Given a creator on the share screen in the app, When they tap the share button, Then the phone's share sheet opens with the same text and an `https://<domain>/s/<code>` link. When they pick Messages and send it to a phone without the app, Then the link opens in that phone's browser and shows the join screen.
- **AT17** (R14) *(manual, both)* Given the share sheet is open, When the tester closes it without choosing, Then nothing else happens and no message shows. Given the done screen's nudge button and Friends & groups' friend link share, When tapped, Then each opens the share sheet with the text the browser would share.
- **AT18** (R13) *(manual, both)* Given a guest who joined a 4-person session in the phone's browser, When they later tap the link and it opens in the app, Then the join screen shows with the "Joined in your browser? Open it there" action. When they tap it, Then the same link opens in the browser with their seat, and the app has joined nothing. Given a 2-person session that's full, When the tester opens it in the app, Then the full screen shows the same action.
- **AT19** (R15) *(manual, both)* Given the swipe screen with system haptics on, When the tester likes and passes cards by button, by swipe and (with a keyboard on Android) by arrow key, Then each recorded swipe gives one light tap. Given a pair session where the other person liked a card first, When the tester likes it, Then the "It's a match!" pop-up comes with a success haptic. Given a results screen with at least one match, When it first shows, Then a success haptic plays once; on a results screen with no match, none plays.
- **AT20** (R15) *(manual, both)* Given the phone's system haptics or vibration turned off, When the tester swipes and matches, Then no haptic plays. Given the same session in a browser, Then no vibration happens.
- **AT21** (R16) *(manual, both)* Given a group of 4 where the tester has finished and waits on the done screen, When the other three join, swipe and finish, Then no haptic plays until the results screen shows. Given a 2-person session where the tester passes a card the other liked, Then only the light swipe tap plays.
- **AT22** (R16) *(auto)* Given the code that triggers haptics, When scanned, Then haptics are called only from the swipe record, the live-match pop-up and the results reveal, never from polling or progress updates.
- **AT23** (R17, R18) *(auto)* Given the marker check, When it reads a request from the iPhone app, the Android app, a normal browser and a browser with a forged marker, Then it reports `ios`, `android`, none and the forged value's platform respectively, and nothing else (no version or ID). Given a scan of `src/`, Then the marker is never passed to `logEvent`, a database write, a URL or analytics.
- **AT24** (R18) *(manual)* Given a tester's session in the app, When the owner reviews the server log lines we write and the session's database rows, Then none contains the marker.
- **AT25** (R19) *(manual, iPhone)* Given the iPhone app, When the tester goes through landing, setup, a session's share, done, places waiting and results screens, Then no nav tabs, no "My Plans" link and no "Save to My Plans" button appear anywhere.
- **AT26** (R19) *(auto)* Given the pages rendered with the iPhone app marker, Then no nav, no "My Plans" link, no Save button and no `/account` link is in the HTML; rendered with the Android marker or none, Then they are present as today.
- **AT27** (R20) *(manual + auto, iPhone)* Given the iPhone app, When the tester opens `/account`, `/account/plans`, `/account/profiles`, `/account/interests` and `/account/plans/save`, Then each shows the "not in the iPhone app" screen with a button to the landing page, and no sign-in form, Google button or account data. *(auto)* Given an iPhone app request to an account route with valid sign-in cookies, Then the response contains no email, name, plan or profile.
- **AT28** (R21) *(manual, iPhone)* Given two testers, one in the iPhone app and one in Safari, When they create, join, swipe, see results, use Swipe again and open a friend link, Then every screen matches Safari's.
- **AT29** (R22) *(manual, Android)* Given a password test account, When the tester signs in inside the Android app, Then the account page shows; My Plans, Save to My Plans, Open here, Friends & groups, Ask a friend and My interests work as in Chrome. When they sign out, Then the account page shows signed out.
- **AT30** (R23) *(manual, Android)* Given the Android app signed out on My Plans, When the tester taps "Continue with Google", Then Google's consent page opens in a Chrome Custom Tab (with the browser's address bar), not in the app. When they agree, Then the app comes back to the front on My Plans, signed in. Given a pending save from a session's "Save to My Plans", Then the app lands on the saved plan instead.
- **AT31** (R24) *(manual, Android)* Given the tester started Google sign-in and then closes the Custom Tab, Then the app shows the account page signed out, and nobody is signed in. Given they finish Google's page but return later than 60 seconds after (simulated), Then the app is not signed in and shows "Google sign-in didn't work". Given the same finished flow, When the phone's Chrome opens `/account` afterwards, Then Chrome is not signed in.
- **AT32** (R24) *(auto)* Given a hand-back code, When it's redeemed twice, after 60 seconds, without the starting install's binding, or with a binding from another install, Then each attempt signs nobody in. Given an attacker's own valid code sent to a victim's app, When the victim's app opens it, Then the victim's app is not signed in to the attacker's account.
- **AT33** (R25) *(manual, both)* Given a tester's seat in the app, When the owner inspects the app's cookies with the platform's web inspector (debug build), Then `p_<sessionId>` has path `/s/<code>` and HttpOnly, and on Android the `acct*` cookies have path `/account`, HttpOnly and SameSite=Lax. Given the Android app, When the tester deletes their account, Then they're signed out and `npm run auth:check`-style checks show the user gone.
- **AT34** (R26) *(manual, owner)* Given App Store Connect and Play Console, When the owner reviews the testing setup, Then TestFlight has only email-invited testers with no public link, Play has only internal testing with a tester email list, and no public listing or other track exists.
- **AT35** (R27) *(manual + auto)* Given the build workflows, When a commit is pushed to any branch, Then no app build runs. When the owner starts the workflow by hand, Then a signed build reaches TestFlight and Play internal testing. *(auto)* Given the repository, Then no signing key, password or store credential is committed, and the workflow masks secrets in logs.
- **AT36** (R28) *(manual)* Given an app build run, When it finishes, Then no Vercel deployment and no database migration happened.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1  | AT1 |
| R2  | AT2, AT3 |
| R3  | AT4 |
| R4  | AT5 |
| R5  | AT6, AT7, AT9 |
| R6  | AT8 |
| R7  | AT9 |
| R8  | AT10, AT11 |
| R9  | AT12 |
| R10 | AT13, AT14 |
| R11 | AT15 |
| R12 | AT16 |
| R13 | AT18 |
| R14 | AT16, AT17 |
| R15 | AT19, AT20 |
| R16 | AT21, AT22 |
| R17 | AT23 |
| R18 | AT23, AT24 |
| R19 | AT25, AT26 |
| R20 | AT27 |
| R21 | AT28 |
| R22 | AT29 |
| R23 | AT30 |
| R24 | AT31, AT32 |
| R25 | AT33 |
| R26 | AT34 |
| R27 | AT35 |
| R28 | AT11, AT36 |

## Proposed copy
- **Offline screen (R5):** title "Can't reach Swipe it out", body "Check your connection and try again.", button "Try again".
- **Open in browser (R13):** secondary action "Joined in your browser? Open it there".
- **iPhone account screen (R20):** title "Not in the iPhone app yet", body "Plans work without an account. To use your account, open this site in Safari.", button "Back to plans". *(Pointing to Safari is a judgement call on guideline 4.8; Q4 offers dropping the second sentence.)*

## Owner checklist (the steps only the owner can do)
Plain words; Claude prepares everything else and walks the owner through each step when it comes up.

1. **Domain (see Q7).** Choose and buy a domain (about 10 to 20 USD a year at a registrar), add it to the Vercel project, and copy the DNS records Vercel shows into the registrar. Then update Supabase Auth's Site URL and redirect URLs and the Google OAuth app's authorised domains to the new domain (Claude gives the exact values).
2. **Apple Developer Program.** Enrol at developer.apple.com with an Apple Account that has two-factor sign-in on. Cost: 99 USD a year. As an individual, your **legal name** is shown as the developer to testers now and on the App Store later; enrolling as an organisation instead needs a D-U-N-S number. Approval can take from hours to a few days.
3. **Google Play Console.** Sign up at play.google.com/console with a Google account. Cost: 25 USD once. Google verifies your identity (ID document) and asks you to confirm an Android phone. A personal account's developer name and a contact email become public at public launch. Note for later: new personal accounts must run a closed test with at least 12 testers for 14 days before they can publish to everyone (check the current rule at that time).
4. **App records.** In App Store Connect, create the app with the bundle ID Claude gives you (for example a reversed form of the domain; it can never change). In Play Console, create the app with the same package name.
5. **Apple key for automated uploads.** In App Store Connect → Users and Access → Integrations, create an API key (role App Manager). Download the `.p8` file once and save it with its Key ID and Issuer ID as GitHub repository secrets (names from the plan). Claude never sees the values.
6. **Android upload key.** Create an upload key on your computer with one command Claude gives you (needs Java, or Android Studio). Save the file (encoded as text) and its passwords as GitHub secrets, and keep a backup somewhere safe offline: if lost, Google support must reset it. Turn on Play App Signing (Google holds the final signing key).
7. **First Android upload by hand.** Google requires the very first build to be uploaded in the Play Console website. Download it from the GitHub Actions run and upload it to Internal testing. Then create a Google Cloud service account with Play Console access for automated uploads, and save its key as a GitHub secret.
8. **Link fingerprint.** Copy the "App signing key certificate" SHA-256 from Play Console and Apple's Team ID from your membership page, and give them to Claude for the verification files (both are public values, not secrets).
9. **GitHub Actions cost.** If the repository is private, macOS build minutes count ten times against the free monthly minutes (2,000 on GitHub Free), so about 200 macOS minutes a month are free; beyond that they're billed per minute (check GitHub's current price; it was about 0.06 USD per minute before 2026). A build is expected to take 10 to 20 minutes and runs only when you start it. Set a GitHub Actions spending limit so it can't surprise you. If the repository is public, standard runners are free.
10. **Testers.** In TestFlight, create an external testing group and invite testers **by email** (no public link); Apple reviews the first build for beta testing, usually within a day or two. In Play Console, add testers' Google account emails to the internal testing list and send them the opt-in link privately. Tell testers in person what Apple and Google collect (install, device and crash data) and that a TestFlight feedback screenshot is sent to you.
11. **Phone checks.** Install TestFlight on an iPhone and the internal test build on an Android phone, and run the manual checks in *Acceptance tests* (Claude gives a short checklist per build).
12. **Before public launch (later spec, not now).** Terms of Use and Privacy Policy pages; App Store privacy labels and Play Data safety form; support URL; age rating; store screenshots and text.

## Assumptions
- **A1:** iPhone-only build; on iPad it runs as an iPhone app.
- **A2:** The Android app turns off web view metrics and Safe Browsing (R4), since it only ever loads our own domain (Q6).
- **A3:** Minimum phone versions are the wrapper tool's current minimums, confirmed in the plan.
- **A4:** Builds start by hand only (R27), since web deploys don't need them.
- **A5:** Haptics: a light tap per recorded swipe, a success haptic on the match pop-up and on a results screen with matches (R15). No haptic on a pass versus a like difference, so a bystander can't tell which by feel.
- **A6:** The old `dating-concierge-psi.vercel.app` address keeps serving as today, with no redirect, so links already shared keep working for their 7 days; the apps and new links use the custom domain (Q7).
- **A7:** The app marker is a fixed suffix on the web view's user agent naming only the platform (Q3).
- **A8:** Testers are invited by email only, at most 100 per platform, through TestFlight external testing and Play internal testing (R26).

## Conflicts with CLAUDE.md and existing code
- **my-plans exception** says session screens offer "Save to My Plans"; the iPhone app hides it (R19). Needs an amendment line in principle 1's my-plans exception and in accounts R2 ("every session screen behaves identically") for the iPhone app: session screens then differ by **platform**, never by sign-in.
- **Accounts exception, Android sign-in:** a sign-in finished in the system browser can't reach the app's cookie jar, so the existing PKCE callback alone can't complete it. Q1's recommended option adds a one-time hand-back code carried in a URL **fragment**; today account codes are "carried only in httpOnly cookies, never in a URL" (my-plans). The fragment never reaches a server, Vercel logs or analytics (fragments are dropped by `maskAnalyticsUrl`), but it does pass through Android's link handling and may appear in Chrome's history; it's single use, 60 seconds and bound to the app install. Needs the user's OK and an accounts-exception amendment.
- **Server-rendered nav outside `<Suspense>`:** CLAUDE.md requires the nav outside `<Suspense>` with a literal `current`, and `cacheComponents` forbids reading request headers outside `<Suspense>`. Hiding the nav on iPhone by a request marker conflicts with that structure; the plan must solve it (for example, hiding by a class set early on the client), without a flash of the tabs and without the server learning anything new beyond the marker. Q3 and Q4 depend on it.
- **"No new dependencies or hosted services without the user's OK":** the wrapper tool, Apple Developer Program, Google Play Console, a domain and macOS runners are all new. D1 to D5 cover them; the plan lists each dependency for the user's OK.
- **Principle 4 (fixed session size):** a person can hold a seat in the browser and another in the app (see review). Flagged as Q2.

## Open questions
1. **How does Google sign-in on Android get back into the app?** The system browser and the app's web view keep separate cookies, so a sign-in finished in the browser doesn't sign the app in.
   - (a) **Recommended:** a one-time hand-back. The app starts sign-in in a Custom Tab with a random binding it also keeps; after Google, our server stores a hashed one-time code (60 seconds, single use, bound to that binding) and sends the browser to an app link with the code in the URL fragment; the app opens it in its web view, which posts the code to our server and gets the sign-in cookies. Nothing secret reaches a server log or analytics; the code may sit in Chrome's history, useless after use.
   - (b) No accounts in the Android app either in v1, the same as iPhone. Simplest and most private; Android account holders use Chrome as today.
   - (c) Android's native Google sign-in (Credential Manager): a Google sheet in the app returns a Google ID token, posted to our server, which signs in with Supabase. No browser, no code in a URL; needs a native plugin, a second Google OAuth client and owner setup in Google Cloud.
   - (d) Password sign-in only in the Android app; the Google button opens the site in Chrome, where the account lives.
2. **What about people who joined a session in their browser and then open the link in the app (or the reverse)?** The app can't see the browser's seat, so in a group that isn't full they'd see the join screen and could take a second seat.
   - (a) **Recommended:** the app's join and full screens show "Joined in your browser? Open it there", which opens the same link in the browser (R13). Small, no new data; relies on the person choosing it.
   - (b) (a), plus on the join screen in the app a confirmation "Already joined this plan on this phone? Don't join twice" before joining. Safer against double seats; one more tap for everyone.
   - (c) Do nothing; accept the risk for testers.
   - (d) Only friend links open in the app in v1; session links keep opening in the browser. No double seats; loses the main native extra Apple wants to see.
3. **How does the site know it's running in the iPhone or Android app?**
   - (a) **Recommended:** a fixed text added to the web view's user agent naming only the platform (for example `SwipeItOutApp ios`), the same for every install. The server and the page can both read it; it's never stored or logged (R17, R18). Vercel sees it as part of the user agent, like any browser's.
   - (b) Only the page's script asks the app through the wrapper's bridge; nothing extra is sent to the server. Most private, but the account tabs and Save button would show briefly before hiding, and account pages are still served in full.
   - (c) A path or query flag on the start address (`/?app=ios`) kept in a cookie. Adds a cookie and a URL flag; not recommended.
4. **What does an iPhone app user see instead of the account features?**
   - (a) **Recommended:** no nav at all (it would have one tab), no "My Plans" link and no Save button; account addresses show "Not in the iPhone app yet" with a button back (proposed copy, without mentioning Safari).
   - (b) As (a), but the account screen also says "To use your account, open this site in Safari". More helpful; could be read by App Review as steering to a login outside the app (guideline 4.8 risk).
   - (c) Keep a nav with only the Plans tab, for consistency with Android.
5. **Where do the app icon and splash screen come from?**
   - (a) **Recommended:** a Tide design snapshot refresh adding an app icon (Tide mark on the brand gradient) and splash (Tide mark on `surface`, light and dark), made in the claude.ai design artifact and committed with the build, as the design-system rule requires.
   - (b) Claude draws them from the existing Tide mark and tokens without a snapshot refresh; faster, but outside the design-system process.
   - (c) The owner supplies their own icon.
6. **Android web view's Google contacts (usage reporting, Safe Browsing).**
   - (a) **Recommended:** turn both off. The app only loads our own domain, so Safe Browsing adds little; it keeps principle 6 tight.
   - (b) Turn off usage reporting, keep Safe Browsing on (lookups are mostly local, with occasional hashed checks to Google).
   - (c) Keep Android's defaults.
7. **Domain: when, and which?**
   - (a) **Recommended:** buy a domain before the first tester build; apps, verification files and Google sign-in move to it; the old `vercel.app` address keeps serving without a redirect (A6). The bundle ID and package name follow the domain and can never change.
   - (b) Build tester apps on the current `vercel.app` address now and move later. Faster start, but moving later needs new app builds, new verification files and new sign-in settings, and links on the old address stop opening the app.
   - (c) Choose the domain now but buy and switch just before public launch; the bundle ID uses it from day one.
8. **Who tests, and how?**
   - (a) **Recommended:** TestFlight external testing with email invites (one Apple beta review per new build version), plus Play internal testing with an email list; at most the owner's existing personal testers.
   - (b) TestFlight internal testing only (testers become users of the owner's App Store Connect team; no Apple review, at most 100).
   - (c) Owner's own phones only for the first build, then (a).

## History
- 2026-12-12 draft written from the owner's request and decisions D1 to D6.
