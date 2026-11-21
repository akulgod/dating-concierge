# Design system reference (snapshot)

A copy of the "Swipe it out" design system, so agents and cloud sessions can read it without access to claude.ai. The live source of truth is the design-system artifact (https://claude.ai/artifact/UjXfmdDYu1tmJjFYveQrG8, private to the owner). If the two disagree, ask the user which wins.

Snapshot taken: 2026-11-12 (refreshed with PickTile and TextField, deck behaviour aligned with the app).

Refreshed 2026-11-21 for `real-places`: the `attribution` colour token, the Google Maps logo files in `assets/google-maps/`, a "Google attribution and place cards" section in `brand-book.md`, and seven component docs: `PlaceCard` (ok, loading and couldn't-load states), `PlaceResultRow` (ok and couldn't-load), `PlacePhoto`, `GoogleMapsLogo`, `GoogleMapsText`, `PhotoCredit` and `GoogleLink`. These are docs only: the reference implementation (`bundle.*`, `index.d.ts`) doesn't include them.

- `brand-book.md`: the usage rules (voice, colour, type, spacing, shape, motion, iconography, accessibility).
- `tokens.json`: every token, with light and dark values and a usage note. Colour values are hex or oklch, and `{name}` is an alias of another token.
- `components/<Name>.md`: guidelines for each of the seventeen components.
- `assets/google-maps/`: Google's official Google Maps logo files, unmodified, with their source and hashes in its `README.md`.
- `components/bundle.css`, `bundle.js`, `index.d.ts`: the reference implementation the previews run (plain CSS + React.createElement). Port it to the app's Tailwind/TSX conventions; don't load it at runtime.
