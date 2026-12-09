# Design system reference (snapshot)

A copy of the **Tide** design system, so agents and cloud sessions can read it without access to claude.ai. The live source is the Tide design-system artifact (https://claude.ai/artifact/VrGNcAZHyhwyS44hMziYAw, private to the owner). If the two disagree, this committed snapshot wins for builds (the design-system decision).

Snapshot taken: 2026-12-03. Tide replaces "Swipe it out" (the previous system, artifact https://claude.ai/artifact/UjXfmdDYu1tmJjFYveQrG8, kept in git history before this commit). The product is still called Swipe it out; Tide is its look. Chosen from three directions on 2026-12-03 (comparison: https://claude.ai/artifact/7Uqjbw9Mj2eyrG8vESeuWU).

**The app doesn't match this snapshot yet.** Until the Tide port lands, `src/app/globals.css` and the components still follow the previous system, and `src/app/design-tokens.test.ts` fails against this `tokens.json`. The port brings them into line.

What changed from the previous system, in short:
- **Colour:** cool blue-grey surfaces instead of warm cream; a solid cobalt `brand` for the primary button instead of the pink-to-tangerine gradient; the cobalt-to-coral gradient (`brand` → `brand-end`) only on the Tide mark (landing hero and match reveal); a `glass` colour for floating chrome; new `cat-neutral-*` art tokens; Google's `attribution` and `google-*` values unchanged.
- **Type:** Figtree (variable 300–900, self-hosted through `next/font`) replaces Bricolage Grotesque; a fluid `display`; `title` at weight 750.
- **Shape:** larger radii (`radius-card` 32, `radius-md` 24, `radius-tile` 18; `radius-sm` removed), pill stamps, a new `shadow-float`, cobalt-tinted shadows.
- **Size and spacing:** `space-7` (28px gutter), `space-8` and `space-16` added; `size-column` 400, new `size-button` 58, `size-action` 68, `size-deck` 500 (60vh).
- **Motion:** new `duration` and `easing` token families and a spring curve. The swipe thresholds are unchanged (100px, 0.5px/ms over 30px, 600px fly-off); the fly-away goes from 220ms to 260ms; the card lifts while dragged and the next card grows with the drag.
- **Components:** `BottomNav` becomes a floating glass capsule; `ActionButton`s become glass; secondary buttons get a 1.5px ring; the landing 🎲 and results 🎉 are replaced by the Tide mark (`ScreenHeader` `mark`); the match results screen and the no-match screen are documented separately.

**Desktop additions (draft, 2026-12-09, for the desktop-layout feature; awaiting the owner's review).** Drafted by an agent from the desktop-layout spec's recommended answers; not yet in the live artifact. They add:
- tokens: `breakpoint-desktop` (1024px, a new `breakpoint` family) and `size-page` (864px);
- `brand-book.md`: a *Desktop* section, and desktop pointers in *Principles*, *Colour* (glass), *Spacing and layout*, *Navigation*, *Components*, *Accessibility* and *Using it in the app*;
- `components/TopNav.md` (new), `components/MyPlansScreen.md` (new), and *Desktop* notes in `LandingScreen.md`, `ResultsScreen.md`, `SwipeScreen.md`, `BottomNav.md` and `Button.md`.
- `bundle.css`, `bundle.js` and `index.d.ts` are **not** updated for desktop: the docs above are the reference. Phone values are unchanged.

Files:
- `brand-book.md`: the usage rules (principles, voice, colour, type, spacing, shape, motion, navigation, iconography, Google attribution, accounts, components, accessibility).
- `tokens.json`: every token with light and dark values and a usage note. Colour values are hex or oklch; `{name}` is an alias. Families: color, type, spacing, radius, shadow, size, breakpoint, blur, duration, easing.
- `tokens.css`: the same tokens compiled as CSS custom properties, switched by `[data-theme]` as the artifact's previews do. The app uses `@media (prefers-color-scheme: dark)` instead (see `brand-book.md`, *Using it in the app*).
- `components/<Name>.md`: guidelines for the twenty components (including `TopNav`, the desktop form of `BottomNav`), plus five whole screens (`LandingScreen`, `SwipeScreen`, `ResultsScreen`, `NoMatchScreen`, `MyPlansScreen`). Screens with a desktop layout carry a *Desktop* section.
- `components/bundle.css`, `bundle.js`, `index.d.ts`: the reference implementation the previews run (plain CSS plus `React.createElement`, namespace `window.Tide`). `bundle.js` embeds Google's logo files byte for byte as data URIs. Port it to the app's Tailwind/TSX conventions; never load it, React or a font from a third party at runtime (`bundle.css` imports Figtree from Google Fonts for the previews only).
- `assets/google-maps/` and `assets/google/`: Google's official files, unmodified, with their sources, hashes and Google's rules. Unchanged by this refresh; the app's `public/` copies are tested against them byte for byte.
