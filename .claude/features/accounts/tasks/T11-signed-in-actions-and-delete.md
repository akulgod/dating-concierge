# T11: Signed-in actions and deletion UI

Feature: accounts
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T10
Parallel group: G
Covers: AT25, AT29a (UI), AT29b (delete while unreachable shows the failure), AT31 (UI), AT33 (back/forward), AT36, AT38 (message); manual L3, L4, L5, L6

## Goal
After this task, the signed-in account page has "Sign out", "Sign out on all devices" and "Delete account". Delete opens a confirmation panel (with "Keep my account"), and the page shows the deletion confirmation, deletion failure and sign-out failure states. A page restored from the back/forward cache reloads.

## Context to read first
- `CLAUDE.md`: *Design system*, *Next 16 gotchas* (client handlers, Activity / navigated-away pages)
- `.claude/features/accounts/spec.md`: *Proposed copy* (account page, delete confirmation, after deletion, deletion failure), R25–R33
- `.claude/features/accounts/plan.md`: *UI* (`account-actions.tsx`, `reload-on-restore.tsx`, `DangerButton`), *User answers* 2 (R42), P15
- `.claude/features/design-system/reference/components/Button.md` (the `danger` variant from T00) and `tokens.json`
- `src/app/account/views/signed-in.tsx`, `src/app/account/account-copy.test.ts` (T10), `src/app/account/actions.ts` (T09), `src/app/s/[code]/views/ui.tsx`

## Design (copied from plan.md)
- **`src/app/s/[code]/views/ui.tsx`**: add `const dangerButton` built exactly as the refreshed `Button.md` `danger` variant says, using only its tokens (expected: the `secondaryButton` string with `border-line-strong` → `border-danger` and `text-ink` → `text-danger`; if T00 added a dedicated danger token, use that). If the snapshot asks for a token `globals.css` lacks, stop and send it back (T00b owns `globals.css`). Export `DangerButton(props: Omit<ComponentProps<"button">, "className">)` → `<button type="button" {...props} className={dangerButton} />` (like `SecondaryButton`, `type` overridable).
- **`views/account-actions.tsx`** (`"use client"`), `AccountActions({ google, children }: { google: boolean; children: ReactNode })`:
  - `const [outState, outAction, outPending] = useActionState(signOut, { kind: "idle" })`; the same for `signOutEverywhere` (`allState`…) and `deleteAccount` (`delState`, `delAction`, `delPending`). `const [confirming, setConfirming] = useState(false)`.
  - **If `delState.kind === "deleted"`:** render only
    - `<ScreenHeader title="Your account is deleted." subtitle="We no longer have your email or name." />`;
    - if `delState.google`: `<p className="text-body text-ink-muted">The app may still be listed under third-party connections in your Google Account; you can remove it there.</p>`;
    - `<PrimaryLink href="/">Back to start</PrimaryLink>`.

    `children` (the rows) are **not** rendered.
  - **Else, if `confirming`:** render the panel alone, without `children`:
    - `<ScreenHeader level={2} title="Delete your account?" subtitle="This permanently deletes your account and everything saved in it, and signs you out on every device. It can't be undone. Sessions you're in aren't affected." />`;
    - `{delState.kind === "failed" && <p role="alert" className="text-body text-danger">We couldn't delete your account. Nothing was removed. Please try again.</p>}`;
    - `<form action={delAction} className="w-full"><DangerButton type="submit" disabled={delPending}>{delPending ? "Deleting…" : "Delete account"}</DangerButton></form>`;
    - `<SecondaryButton onClick={() => setConfirming(false)} disabled={delPending}>Keep my account</SecondaryButton>`.
  - **Else (default):**
    - `{children}`;
    - `{(outState.kind === "failed" || allState.kind === "failed") && <p role="alert" className="text-body text-danger">Couldn't sign out. Please try again.</p>}`;
    - `<form action={outAction} className="w-full"><SecondaryButton type="submit" disabled={outPending}>{outPending ? "Signing out…" : "Sign out"}</SecondaryButton></form>`;
    - `<form action={allAction} className="w-full"><SecondaryButton type="submit" disabled={allPending}>{allPending ? "Signing out…" : "Sign out on all devices"}</SecondaryButton></form>`;
    - `<DangerButton onClick={() => setConfirming(true)}>Delete account</DangerButton>`.
  - Wrap each state's content in `<div className="flex w-full flex-col items-center gap-4">`.
- **`views/signed-in.tsx`**: move the header, `<dl>` and notes into `children` of `<AccountActions google={account.google}>…</AccountActions>`, and render `<ReloadOnRestore />` once, outside it.
- **`views/reload-on-restore.tsx`** (`"use client"`): `useEffect(() => { const f = (e: PageTransitionEvent) => { if (e.persisted) location.reload(); }; window.addEventListener("pageshow", f); return () => window.removeEventListener("pageshow", f); }, [])`; renders `null`.
- Delete while Supabase Auth is unreachable shows the deletion-failure message (the flow returns `failed`); no new UI.
- The sign-out failure (R42, AT29a): the person stays on the signed-in view with the rows, the message shows, and nothing is cleared. A retry works once Supabase is back.

## Files
- Create: `src/app/account/views/account-actions.tsx`, `src/app/account/views/reload-on-restore.tsx`
- Modify: `src/app/account/views/signed-in.tsx`, `src/app/s/[code]/views/ui.tsx`, `src/app/account/account-copy.test.ts`

## Steps
1. Extend `account-copy.test.ts`; see it fail.
2. Implement. Run `npm run check`, `npm test` (design scans, `client-handlers.test.ts`) and `npm run build`.
3. Run L3–L6 locally; note the results (or hand them to the user if no browser is available).

## Tests
Add to `src/app/account/account-copy.test.ts`:
- "AT31: account page strings": `account-actions.tsx` contains "Sign out", "Sign out on all devices", "Delete account", "Delete your account?", the confirmation body exactly, "Keep my account", "Your account is deleted.", "We no longer have your email or name.", the Google connections sentence exactly, "Back to start" and "Deleting…".
- "AT38: deletion failure copy": `account-actions.tsx` contains "We couldn't delete your account. Nothing was removed. Please try again.".
- "AT25: no change of password, email or name": across `src/app/account/**/*.tsx`, case-insensitive, none of `change password`, `new password`, `update password`, `change email`, `edit name`, `change name`; and no `<input`, `TextInput` or `PasswordInput` in `account-actions.tsx` or `signed-in.tsx`.
- "AT36: keep my account posts nothing": in `account-actions.tsx`, "Keep my account" is on a `SecondaryButton` with `onClick` and is not inside a `<form` (assert that the substring between the nearest preceding `<form` and "Keep my account" contains `</form>`).
- "deleted view hides the rows": `account-actions.tsx` renders `{children}` only in the default branch (count of `{children}` is 1).
- "AT33: restores reload": `reload-on-restore.tsx` starts with `"use client"` and contains `pageshow`, `persisted`, `location.reload` and `removeEventListener`.
- "DangerButton follows the snapshot": `ui.tsx` exports `DangerButton` and its class string uses the danger token(s) named in `Button.md`.
- "AT29a: sign-out failure copy": `account-actions.tsx` contains "Couldn't sign out. Please try again." inside the default branch (with `{children}`).

Manual (local; list in the PR):
- **L3 Sign out and replay (AT29):**
  1. Sign in (L1). In DevTools copy the values of every `acct*` cookie.
  2. Click "Sign out" → the signed-out view; the `acct*` cookies are gone.
  3. Re-create the cookies with the copied values (DevTools → Application → Cookies, Path `/account`) and reload `/account` → still signed out.
- **L3a Sign-out failure (AT29a, R42):** sign in; stop the auth container (`docker stop supabase_auth_<project_id>`); click "Sign out", then "Sign out on all devices". Each shows "Couldn't sign out. Please try again.", the rows stay, and the `acct*` cookies are unchanged in DevTools. Start auth again and click "Sign out" → signed out.
- **L4 Sign out everywhere (AT30, password variant):**
  1. Sign in as the same user in browser A and a private window B.
  2. On A click "Sign out on all devices" → A shows signed out.
  3. Reload `/account` in B within a minute (its access token is unexpired) → signed out.
- **L5 Delete (AT35, AT36, AT38, AT39):**
  1. Signed in on A and B.
  2. On A: "Delete account" → the confirmation panel. "Keep my account" → back to the page, still signed in (nothing deleted).
  3. "Delete account" → "Delete account": the deleted confirmation, without the Google sentence (password account).
  4. B's reload → signed out. Signing in again with the same email and password → "That email and password didn't work.".
  5. Studio (or SQL) shows no user with that email.
  6. Failure: sign in as a new user, then `docker stop supabase_auth_<project_id>` (or stop the stack's auth container) and delete. "We couldn't delete your account. Nothing was removed. Please try again." appears. Restart auth, reload: still signed in, and the user exists.
  7. AT39: with a session created and swiped by the same browser before deleting, the session link still works the same afterwards.
- **L6 Back after sign-out (AT33):** sign in; open `/` by URL; open `/account` again; click "Sign out"; press Back twice. No page shows the email or name (a restored page reloads to signed out). The response headers of `/account` show `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`.

## Done when
- [ ] `npx vitest run src/app/account/account-copy.test.ts` passes; `npm test` green
- [ ] `npm run check` and `npm run build` pass
- [ ] L3–L6 run and noted, or listed for the user
- [ ] One commit on the feature branch: `T11: Signed-in actions and deletion UI`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Landing link (T12), CLAUDE.md (T13), any change to the flows or actions (send problems back instead).

## Notes / blocked reason
Added `DangerButton` (border-danger, text-danger, no new token). `AccountActions` takes `google` per the design but doesn't use it (the deleted state carries its own `google`). Manual L3, L3a, L4, L5, L6 not run (no browser or auth stack here); left for the user.
