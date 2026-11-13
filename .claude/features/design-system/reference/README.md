# Design system reference (snapshot)

A copy of the "Swipe it out" design system, so agents and cloud sessions can read it without access to claude.ai. The live source of truth is the design-system artifact (https://claude.ai/artifact/UjXfmdDYu1tmJjFYveQrG8, private to the owner). If the two disagree, ask the user which wins.

Snapshot taken: 2026-11-12 (refreshed with PickTile and TextField, deck behaviour aligned with the app).

- `brand-book.md`: the usage rules (voice, colour, type, spacing, shape, motion, iconography, accessibility).
- `tokens.json`: every token, with light and dark values and a usage note. Colour values are hex or oklch, and `{name}` is an alias of another token.
- `components/<Name>.md`: guidelines for each of the ten components.
- `components/bundle.css`, `bundle.js`, `index.d.ts`: the reference implementation the previews run (plain CSS + React.createElement). Port it to the app's Tailwind/TSX conventions; don't load it at runtime.
