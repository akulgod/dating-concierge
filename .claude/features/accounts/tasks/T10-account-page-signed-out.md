# T10: Account page: shell, signed-out and unavailable

Feature: accounts
Status: done
Model: sonnet
Depends on: T09, T00b
Parallel group: F (with T12)
Covers: R43 and AT29b (view), spec *UI and design* (Google button), AT6, AT16 (no photo shown), AT20, AT21 (UI part), AT24 (copy part), AT45 (UI part); manual L1, L2, L7, L8, L11

## Goal
After this task, `/account` renders, with a static shell and a Suspense child, one of four views:
- the preview/unavailable message;
- the couldn't-check message, when Supabase Auth can't be reached;
- the signed-out view: "Continue with Google" plus the email-and-password form, with both failure messages;
- a read-only signed-in view: email, name or "No name", created date, notes.

The signed-in actions come in T11.

## Context to read first
- `CLAUDE.md`: *Design system* (tokens only, components, no `className` prop, focus), *Next 16 gotchas* (cookies inside `<Suspense>`, "A module that sets an `on*={…}` prop must be `"use client"`", views in their own files, the view streams in after the first HTML)
- `.claude/features/accounts/spec.md`: *Proposed copy*, R5, R17, R18, R20, R28, R40
- `.claude/features/accounts/plan.md`: *UI*, P15
- `.claude/features/design-system/reference/components/GoogleSignInButton.md`, `assets/google/README.md`, `tokens.json` (T00) and the tokens in `src/app/globals.css` (T00b)
- `src/app/s/[code]/page.tsx` (shell + Suspense pattern), `src/app/s/[code]/views/ui.tsx`, `text-field.tsx`, `src/app/create-form.tsx` (a `useActionState` form), `src/app/s/[code]/views/picks-copy.test.ts` (copy-test pattern)
- `src/lib/auth/server.ts` (`loadAccountView`), `src/app/account/actions.ts` (T09)

## Design (copied from plan.md)
- **`src/app/account/page.tsx`**:
  - `export const metadata = { title: "Your account · Swipe it out" }`.
  - The default export renders `<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center"><div className="flex w-full max-w-sm flex-col items-center gap-6"><Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}><AccountScreen /></Suspense></div></main>`.
  - `AccountScreen` (async, same file) awaits `loadAccountView()` and switches: `unavailable` → `<UnavailableView />`; `unreachable` → `<UnreachableView />`; `signed_out` → `<SignedOutView googleFailed={v.googleFailed} />`; `signed_in` → `<SignedInView account={v.account} />`.
  - No `'use cache'`.
- **`views/unavailable.tsx`**: `<ScreenHeader title="Your account" />`, `<p className="text-body text-ink-muted">Sign-in isn't available on preview builds.</p>`, and a "Back to start" link (`<Link href="/" className="text-body-sm text-ink-muted underline underline-offset-4">`). No form, no button.
- **`views/unreachable.tsx`** (Server Component): `<ScreenHeader title="Your account" />`, `<p role="alert" className="text-body text-ink">Couldn't load your account right now. Please try again.</p>`, `<PrimaryLink href="/account" prefetch={false}>Try again</PrimaryLink>`, and "Back to start". No sign-in form or Google button, no cookie read or write.
- **`views/signed-out.tsx`** (Server Component), in order:
  - `<ScreenHeader title="Your account" subtitle="Optional. Save things for next time. We keep your email and name, nothing else, and never link them to your sessions." />`;
  - if `googleFailed`, `<p role="alert" className="text-body text-danger">Sign-in didn't work. Please try again.</p>`;
  - `<GoogleButton />`;
  - a divider: `<p className="text-body-sm text-ink-muted">or</p>`;
  - `<PasswordForm />`;
  - `<p className="text-body-sm text-ink-muted">Forgot your password? Ask the person who set up your account.</p>`;
  - "Back to start" (as above).
- **`views/google-button.tsx`** (Server Component, no handlers): `GoogleSignInButton`, built exactly as `GoogleSignInButton.md` specifies (shape, size, padding, logo size, light and dark through T00's tokens; no hex in the component). Markup: `<form action="/account/google" method="post" className="w-full"><button type="submit" className="…from the snapshot…"><img src="/google/<logo file>" alt="" width={…} height={…} />Continue with Google</button></form>`.
- **`public/google/`**: copy the logo file(s) from `.claude/features/design-system/reference/assets/google/` byte for byte (the SHA-256 must match that README). Self-hosted; never referenced from a Google host. If the snapshot needs a different file per theme, use `<picture>` with a `prefers-color-scheme` `<source>`, or whatever the doc prescribes.
- **`views/password-form.tsx`** (`"use client"`):
  - `const [state, formAction, pending] = useActionState(signInWithPassword, { failed: false })`.
  - `const [email, setEmail] = useState("")`; `const [resetKey, setResetKey] = useState(0)`; `useEffect(() => { if (state.failed) setResetKey((k) => k + 1) }, [state])`.
  - `<form action={formAction} className="flex w-full flex-col gap-4">` containing:
    - `<TextInput id="email" name="email" label="Email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />`;
    - `<PasswordInput key={resetKey} id="password" name="password" label="Password" autoComplete="current-password" maxLength={1024} />`;
    - `{state.failed && <p role="alert" className="text-body text-danger">That email and password didn't work.</p>}`;
    - `<PrimaryButton type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</PrimaryButton>`.

    No `required`, no `method`, no `action` string.
- **`src/app/s/[code]/views/text-field.tsx`** gains `PasswordInput`: the same props, markup and classes as `TextInput`, but `type="password"` (and no `below`).
- **`views/signed-in.tsx`** (Server Component; T11 adds the actions):
  - `<ScreenHeader title="Your account" />`.
  - `<dl className="flex w-full flex-col gap-3 text-left">` with three `<div>`s, each `<dt className="text-body-sm text-ink-muted">` + `<dd className="text-body text-ink break-words">`: "Email" → `account.email`; "Name" → `account.name ?? "No name"`; "Account created" → `account.created`.
  - If `account.google`: `<p className="text-body-sm text-ink-muted">Your email and name come from Google. Change them there, and we'll update them next time you sign in with Google.</p>`. If `account.password`: `<p …>Your password was set by the person who set up your account. Ask them if you need it reset.</p>`.
  - No `<img>`, avatar or id.

## Files
- Create: `src/app/account/page.tsx`, `src/app/account/views/unavailable.tsx`, `src/app/account/views/unreachable.tsx`, `src/app/account/views/signed-out.tsx`, `src/app/account/views/google-button.tsx`, `src/app/account/views/password-form.tsx`, `src/app/account/views/signed-in.tsx`, `src/app/account/account-copy.test.ts`, `public/google/<logo file(s) from the snapshot>`
- Modify: `src/app/s/[code]/views/text-field.tsx`

(More than 5 files: each view is small, and CLAUDE.md asks for one file per screen.)

## Steps
1. Write `account-copy.test.ts`; see it fail.
2. Build the views and the page. Run `npm run check`, `npm test` (including `design-system-scan.test.ts`, `design-tokens.test.ts`, `client-handlers.test.ts`) and `npm run build` (`/account` listed as `◐` partial or `ƒ`; note it).
3. Run the manual checks L1, L2, L7 and L8 below locally (`npm run dev` plus local Supabase; in cloud, `bash scripts/cloud-supabase.sh`). Record results in *Notes*. They're also listed in the PR as manual.

## Tests
File `src/app/account/account-copy.test.ts` (reads the view files as text):
- "AT6: signed-out copy": `signed-out.tsx` contains "Your account", the subtitle string exactly, "Sign-in didn't work. Please try again.", "or", "Forgot your password? Ask the person who set up your account." and "Back to start". `google-button.tsx` contains "Continue with Google". `password-form.tsx` contains `label="Email"`, `label="Password"`, "Sign in", "Signing in…" and "That email and password didn't work.".
- "AT6/AT24: no other method or flow": across all `src/app/account/**/*.tsx`, case-insensitive, none of: `sign up`, `sign-up`, `signup`, `create account`, `register`, `magic link`, `one-time`, `otp`, `reset password`, `forgot password?</` (a link), `phone`, `apple`, `passkey`.
- "AT20: the password form posts through the action": `password-form.tsx` contains `action={formAction}` and doesn't contain `method=`, `action="`, `GET` or `searchParams`. It's a `"use client"` module.
- "AT20: credentials never in a URL": no file under `src/app/account/` contains `?email`, `&email`, `?password` or `password=`.
- "password field is type password": `text-field.tsx` exports `PasswordInput` with `type="password"`; `password-form.tsx` uses `PasswordInput` with `key={resetKey}`.
- "AT16: no photo": `signed-in.tsx` contains no `<img`, `avatar` or `picture`; it contains "Email", "Name", "Account created", "No name" and both note strings exactly.
- "couldn't check: copy and retry": `unreachable.tsx` contains "Couldn't load your account right now. Please try again.", `href="/account"` and "Try again", and no `<form`, `GoogleButton`, `PasswordForm`, `cookies` or `setNotice`. `page.tsx` handles `"unreachable"`.
- "AT45: preview copy": `unavailable.tsx` contains "Sign-in isn't available on preview builds." and no `<form` or `Button`.
- "Google button is a plain POST form": `google-button.tsx` contains `action="/account/google"` and `method="post"`, and no `on[A-Z]` handler.
- "logo is self-hosted and unmodified": `google-button.tsx` references `/google/` only (no `http`); each file in `public/google/` has the SHA-256 listed in `.claude/features/design-system/reference/assets/google/README.md` (compute with `node:crypto`).
- Existing `design-tokens.test.ts` and `design-system-scan.test.ts` stay green: no hex or palette colours in the component; Google colours only through T00's tokens.

Manual (local; list in the PR):
- **L1 Password sign-in (AT19, AT20, AT23, AT28):**
  1. Create a confirmed user `l1@example.invalid` with a 12+ char password and no name (Studio → Authentication → Add user, Auto Confirm on; or the admin curl from T08).
  2. Open http://localhost:3000/account and sign in. You land on `/account` showing the email, "No name" and today's date (UTC).
  3. DevTools → Network: the submit is a POST to `/account`; no URL contains the email or password.
  4. DevTools → Application → Cookies: `acct` (and maybe `acct.0`…) is HttpOnly, SameSite Lax, Path `/account` (Secure only in production builds). `document.cookie` in the console shows no `acct`.
  5. The dev-server output has no email or password.
- **L2 Failures look the same (AT21, AT22):**
  1. Signed out, submit: a wrong password; an unknown email; an empty password; `not-an-email`.
  2. Each shows "That email and password didn't work." and the password field is empty.
  3. In Network, compare the wrong-password and unknown-email responses: same status; same headers apart from `date`; identical bodies; each takes about ≥ 1 s.
- **L7 Callback failures (AT13 local, AT14, AT15):**
  1. Visit `/account/google/callback?code=bogus-code-123`, then `/account/google/callback?error=access_denied&error_description=nope`, then `/account/google/callback` with no params.
  2. Each lands on exactly `http://localhost:3000/account` (no query) showing "Sign-in didn't work. Please try again.", signed out.
  3. The page HTML (View Source) and the dev-server log contain neither `bogus` nor `nope`.
  4. Also: click "Continue with Google" (local Google not configured is fine). Delete the `acct-code-verifier` cookie before Google returns, or paste the callback URL into a private window: generic failure.
- **L11 Couldn't check (AT29b, R43):**
  1. Sign in (L1). Note the `acct*` cookie values in DevTools.
  2. `docker stop supabase_auth_<project_id>`; reload `/account` → "Couldn't load your account right now. Please try again." with "Try again" (within about 5 s); the cookies are unchanged.
  3. Start auth again; click "Try again" → the signed-in view, the same account.
  4. Sign out, put the old cookie values back, reload → the signed-out view (an invalid sign-in is not "couldn't check").
- **L8 Preview (AT45 local):**
  1. Stop the dev server; run `VERCEL_ENV=preview npm run dev`.
  2. `/account` shows "Sign-in isn't available on preview builds." with no button or form.
  3. `curl -si -X POST http://localhost:3000/account/google` → 303 to `/account` with no Supabase `Location`.
  4. The dev-server log shows no request to `127.0.0.1:55321`.

## Done when
- [ ] `npx vitest run src/app/account/account-copy.test.ts` passes; `npm test` green (design scans included)
- [ ] `npm run check` and `npm run build` pass
- [ ] L1, L2, L7, L8, L11 run and noted (or marked "needs the user locally" if the cloud session can't run a browser; then give the curl/HTML-level evidence you could gather)
- [ ] One commit on the feature branch: `T10: Account page: shell, signed-out and unavailable`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Sign-out, delete and their states (T11); the landing link (T12).

## Notes / blocked reason

- Build: `/account` is `◐` (partial prerender, static shell + Suspense).
- Deviations: added `views/back-link.tsx` (shared `BackToStart`), so the copy test checks `<BackToStart />` in `signed-out.tsx` and the text in `back-link.tsx`. Strings with apostrophes are `{"..."}` expressions so the copy test can match them exactly (and lint's no-unescaped-entities passes). `password-form.tsx` has an eslint-disable for `react-hooks/set-state-in-effect` on the prescribed reset effect. `google-button.tsx` has an eslint-disable for `no-img-element` (as the other self-hosted logos). Logo: `public/google/g-logo.png`, SHA-256 verified by the test.
- Manual: L8 run at curl level (preview: message shown, no form/button, POST /account/google -> 303 /account, no 55321 requests). L1, L2, L7 (full), L11 need local Supabase plus a browser: needs the user locally. Local `.env.local` placeholder makes the account unavailable, so the signed-out HTML was not rendered here. L7 partial: bogus callback -> 303 to `/account` with no query; Next's own dev request log line prints the request URL (`?code=bogus-123`), which is the dev server's logger, not our code.
