# Design system reference (snapshot)

A copy of the "Swipe it out" design system, so agents and cloud sessions can read it without access to claude.ai. The live source of truth is the design-system artifact (https://claude.ai/artifact/UjXfmdDYu1tmJjFYveQrG8, private to the owner). If the two disagree, ask the user which wins.

Snapshot taken: 2026-11-12 (refreshed with PickTile and TextField, deck behaviour aligned with the app).

Refreshed 2026-11-21 for `real-places`: the `attribution` colour token, the Google Maps logo files in `assets/google-maps/`, a "Google attribution and place cards" section in `brand-book.md`, and seven component docs: `PlaceCard` (ok, loading and couldn't-load states), `PlaceResultRow` (ok and couldn't-load), `PlacePhoto`, `GoogleMapsLogo`, `GoogleMapsText`, `PhotoCredit` and `GoogleLink`. These are docs only: the reference implementation (`bundle.*`, `index.d.ts`) doesn't include them.

Refreshed 2026-11-22 for `accounts`: the `google-fill`, `google-stroke` and `google-text` colour tokens (from Google's Sign in with Google branding guidelines), Google's standard-colour G logo files in `assets/google/`, an "Accounts" section in `brand-book.md`, a new `GoogleSignInButton` component doc (light and dark), a `danger` variant in `Button.md`, a password-field line in `TextField.md`, and a wider usage note on the `danger` token. These are docs and tokens only: the reference implementation (`bundle.*`, `index.d.ts`) doesn't include them.

Refreshed 2026-11-26 for `bottom-nav`: a new `BottomNav` component (the app shell's three tabs, with its three inline SVG icons), a *Navigation* section in `brand-book.md` and a line on nav icons under *Iconography and imagery*. No new tokens. Unlike the two refreshes above, the reference implementation includes it: `bundle.css`, `bundle.js` and `index.d.ts` have `BottomNav`.

Refreshed 2026-11-28 for `group-profiles`: `BottomNav` gains a fourth tab, Friends (`/account/profiles`), with a new two-people icon (outline, and filled on the current tab), in the order Plans, Friends, Interests, Account. The My interests and My account tabs' labels become "Interests" and "Account" (the screens keep their "My interests" and "My account" titles). The bar's side gutter narrows to `space-2` with no gap between tabs, so all four labels fit on one line at 320px (76 × 54 tabs; "Interests", the longest, is about 56px). Updated `components/BottomNav.md`, the `BottomNav` parts of `bundle.css`, `bundle.js` and `index.d.ts`, and the nav lines in `brand-book.md` (*Navigation*, *Iconography and imagery*, *Components*). No new tokens.

- `brand-book.md`: the usage rules (voice, colour, type, spacing, shape, motion, iconography, accessibility).
- `tokens.json`: every token, with light and dark values and a usage note. Colour values are hex or oklch, and `{name}` is an alias of another token.
- `components/<Name>.md`: guidelines for each of the nineteen components.
- `assets/google-maps/`: Google's official Google Maps logo files, unmodified, with their source and hashes in its `README.md`.
- `assets/google/`: Google's official standard-colour G logo for the Sign in with Google button, unmodified, with its source, hashes and Google's usage rules in its `README.md`.
- `components/bundle.css`, `bundle.js`, `index.d.ts`: the reference implementation the previews run (plain CSS + React.createElement). Port it to the app's Tailwind/TSX conventions; don't load it at runtime.
