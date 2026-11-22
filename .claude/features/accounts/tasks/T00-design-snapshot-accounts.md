# T00: Design snapshot refresh for accounts

Feature: accounts
Status: todo <!-- todo → in-progress → done | blocked -->
Model: opus <!-- Google's sign-in branding guidelines have to be read and applied with judgment (theme choice, sizes, padding, logo use, wording) to fit the snapshot's tokens and components -->
Depends on: none
Parallel group: A (with T01)
Covers: spec *UI and design* (user decision 2026-11-22); prepares AT6, AT31, AT36 UI

## Goal
After this task, the design-system snapshot in `.claude/features/design-system/reference/` documents two things, docs and tokens only:
- a `GoogleSignInButton` component (light and dark), following Google's official sign-in branding guidelines, with the standard G logo self-hosted in `assets/google/`;
- a `danger` variant of `Button`.

T00b then syncs the new tokens into `globals.css`; T10 and T11 build the components.

## Context to read first
- `CLAUDE.md`: *Design system* (source of truth, tokens only, the snapshot wins; design changes arrive as a refreshed snapshot)
- `git show 6b2cc18`: the real-places refresh. Copy its shape: README line, `assets/<name>/` with an unmodified file plus a `README.md` giving source URL, date and SHA-256, tokens with light and dark values, a brand-book section, and component docs.
- `.claude/features/design-system/reference/README.md`, `brand-book.md`, `tokens.json`, `components/Button.md`, `components/GoogleMapsLogo.md`, `assets/google-maps/README.md`
- `.claude/features/accounts/spec.md`: *Proposed copy* ("Continue with Google", "Delete account" (danger), "Keep my account")
- `.claude/features/accounts/plan.md`: *UI*, P15

## Design (copied from plan.md)
- **Source:** Google's "Sign in with Google" branding guidelines, read live: https://developers.google.com/identity/branding-guidelines (follow any redirect within `developers.google.com`). Record the URL and date. The logo comes from the download those guidelines link to (Google's official sign-in assets), **unmodified**.
- **If the guidelines page or the official asset download can't be fetched, set `Status: blocked` and say so.** Don't reconstruct colours, sizes or the logo from memory.
- **`assets/google/`:** the official standard-colour "G" logo file(s) needed for the light and dark buttons, unmodified, plus a `README.md` giving the source URL, the date, the file names as downloaded and each file's SHA-256 (`sha256sum`). Also record the usage rules quoted from the guidelines: logo on a white or neutral background, never recoloured, minimum size, and so on.
- **`tokens.json`:** add only the colours the guidelines prescribe that no existing token matches (expected: button fill, stroke and text for the light and dark themes). Each token gets a light and a dark value and a usage note naming the guideline; use the file's existing naming and format. Prefer one token per role with light and dark values (e.g. `google-fill`, `google-stroke`, `google-text`), so components stay theme-free. Note which guideline line each value comes from.
- **`components/GoogleSignInButton.md`:**
  - When to use it: the account sign-in screen only.
  - What the caller provides: nothing; the label "Continue with Google" is fixed, like the place-card copy.
  - The shape: pill to match `Button`, if the guidelines allow it (they offer rectangular and pill); otherwise record the reason.
  - Full width in the column, minimum height 48 px (`min-h-12`), and padding and logo size as the guidelines state.
  - The font: the guidelines specify Roboto Medium. The app never loads a third-party font (CLAUDE.md), so record the guidelines' wording on font substitution and the decision: Bricolage at `text-button`, or block if the guidelines forbid substitution.
  - The light and dark variants, which follow `prefers-color-scheme` through the tokens.
  - The pressed state, matching `Button` (scale 0.95), if allowed. Disabled and pending: "Continue with Google" never shows pending (it's a plain POST navigation).
  - Focus: the global ring.
  - What not to do (quoted from the guidelines).
- **`components/Button.md`:** add a `danger` variant: an outlined pill like `secondary`, in the existing `danger` colour for border and text. It's for irreversible actions only ("Delete account"), and the screen's escape route ("Keep my account") is `secondary`. If a new token is needed (for example a danger border distinct from danger text), add it to `tokens.json` with light and dark values; otherwise reuse `danger`.
- **`brand-book.md`:** a short "Accounts" section: the Google button is the only third-party-branded control, and nothing else may use Google colours; destructive actions use the danger button and always come after a confirmation screen.
- **`components/TextField.md`:** one line noting the password field: the same style as the text input, with `type="password"` (T10's `PasswordInput`).
- **`README.md`:** a line "Refreshed 2026-11-22 for `accounts`: …" naming every addition, as the real-places line does. Update the component count and the `assets/` list. Docs and tokens only: `components/bundle.css`, `bundle.js` and `index.d.ts` are unchanged.

## Files
- Create: `.claude/features/design-system/reference/components/GoogleSignInButton.md`, `.claude/features/design-system/reference/assets/google/` (logo file(s) + `README.md`)
- Modify: `.claude/features/design-system/reference/tokens.json`, `components/Button.md`, `components/TextField.md`, `brand-book.md`, `README.md`

## Steps
1. Fetch the guidelines and the asset download; record URL, date and hashes. On failure, block.
2. Write the docs and tokens.
3. Check that `tokens.json` is still valid JSON (`node -e "JSON.parse(require('fs').readFileSync('.claude/features/design-system/reference/tokens.json','utf8'))"`).
4. `npm test`. `src/app/design-tokens.test.ts` is expected to fail **only** on the new tokens (T00b adds them to `globals.css`); every other test passes. Note the failing test names in *Notes*.

## Tests
- `tokens.json` parses, and each new token has a light value, a dark value and a usage note.
- Each SHA-256 in `assets/google/README.md` matches `sha256sum` of the committed file.
- `git diff --stat` touches only `.claude/features/design-system/reference/` and this file; `bundle.*` and `index.d.ts` are untouched.
- `npm test`: only the expected `design-tokens.test.ts` cases fail (listed in *Notes*).

## Done when
- [ ] Guidelines read and recorded (URL, date, quoted rules); the logo is the official asset, unmodified, with its hash
- [ ] `GoogleSignInButton.md`, the danger variant in `Button.md`, the brand-book section, the README line, and the tokens with light and dark values
- [ ] One commit on the feature branch: `T00: Design snapshot refresh for accounts`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `globals.css` (T00b), any component code (T10, T11), `bundle.*`.

## Notes / blocked reason
