# T14: CLAUDE.md for Tide

Feature: tide
Status: done
Model: sonnet
Depends on: T13
Parallel group: G
Covers: R53, AT25, AT11 (command check), AT12

## Goal
CLAUDE.md describes Tide as the design system:
- the product is still called Swipe it out, set in Figtree;
- the new token families, glass and reduced transparency;
- the gradient-only-on-the-mark and one-cobalt-control rules;
- the new building blocks (`ScreenActions`, `SCREEN_MAIN` and `SCREEN_BODY`, the Tide mark, `CardLogoPull`).

*Current status* records the port. *Later candidates* drops the celebratory results reveal. The branch passes every gate, and the AT11 diff check is clean.

## Context to read first
- `CLAUDE.md` (all of it, especially *Product*, *Current status*, *Design system* and *Next 16 gotchas*).
- `.claude/features/tide/spec.md`: R53, AT11, AT25.
- `.claude/features/tide/plan.md`: *Tokens and global CSS*, *Class vocabulary*, *Components*, *UI: thumb-first per screen*.
- The finished `src/app/globals.css`, `ui.tsx`, `tide-mark.tsx`, `column.ts` and `google-maps-attribution.tsx`.

## Design (what to write; keep CLAUDE.md's existing style: plain sentences, no task, spec or AT IDs in code comments, though feature names are fine here)
1. **`## Design system ("Swipe it out")`** becomes `## Design system (Tide)`. Its opening bullet says Tide is the look of Swipe it out (product name unchanged), chosen 2026-12-03, and that the snapshot in `.claude/features/design-system/reference/` is the source of truth. Keep the snapshot-wins and port-don't-import rules. Then:
   - **Tokens only:** colour, shadow, type, radius, size, blur, duration and easing tokens.
     - Light colours, type, radii, blur, easings and the `animate-*` names live in `@theme static`.
     - Shadows, `--dur-*` and `--size-*` are plain `:root` properties, used as `shadow-(--shadow-x)`, `duration-(--dur-x)` and `min-h-(--size-x)`. Sizes stay out of `@theme`, because Tailwind reads `--size-*` as the `size-*` namespace.
     - Spacing is Tailwind's 4px step, which equals Tide's `space-N`. Only the 11 steps are allowed, plus Google's fixed values and `calc(--spacing(N)+env(safe-area-inset-*,0px))`.
     - Never use `duration-<number>`; the only arbitrary duration is the deck's reduced-motion `200ms`.
     - `ease-out`, `ease-spring` and `ease-in-out` are Tide's curves.
     - `globals.css` also holds `@custom-variant reduce-transparency` and `tall`, the `type-hero`, `tide-mark` and `art-*` utilities (token-only `color-mix()`), and the mark keyframes. Change `globals.css` only with a snapshot refresh.
   - **Roles** (enforced by `design-system-scan.test.ts`):
     - `bg-brand` only on the primary button;
     - the `brand` → `brand-end` gradient only on the Tide mark;
     - glass (`bg-glass backdrop-blur-glass backdrop-saturate-160 shadow-(--shadow-float)` plus the two `reduce-transparency:` overrides) only on the bottom nav capsule and the Pass and Like buttons;
     - `shadow-button` only on the primary button, `shadow-card` only on deck cards and the live-match sheet;
     - `like` and `pass` only in the deck;
     - `danger` never a fill;
     - `attribution` only on "Google Maps"; `google-*` only on the Google button.

     At most one primary button per screen. Two exceptions keep today's roles: the Friends & groups editor's "Save" while "Plan for friends" shows, and more than one "Open here" on My Plans. Inline Google text links are exempt from the 48 × 48 tap-target rule.
   - **Font:** Figtree, variable (300–900), via `next/font/google` in `src/app/layout.tsx` (`--font-figtree`), self-hosted at build time. Bricolage Grotesque was removed.
   - **Motion:** spring press (`active:scale-96`, action buttons 0.90, nav icon 0.94) over `dur-press` on `ease-spring`, with `motion-reduce:` no scale. The landing mark morphs. The results reveal is CSS on mount (`ScreenHeader mark="match"`), so re-renders don't replay it. The pop-up enters over `dur-instant`. The deck's motion is in `swipe-deck.tsx`: the top card's transition by state, and the next card's growth via the inline `--grow` variable under `motion-safe:`. Nothing reads reduced motion during render.
   - **Reduced transparency:** the glass becomes solid `surface-raised` through the `reduce-transparency:` variant.
   - **Layout:**
     - every page's `<main>` uses `SCREEN_MAIN` and its body `SCREEN_BODY` (`src/app/shell/column.ts`): a 400px column, 28px gutter, 48px top and bottom, plus safe areas, with content from the top;
     - a screen's trailing buttons go in `ScreenActions` (`ui.tsx`), the thumb-first bottom group;
     - a root that holds one needs `flex-1`;
     - `SetupLauncher` takes `before` and `after` around its button, inside that group.
   - **Components:** update the list.
     - `ui.tsx` gains `ScreenActions`, and `ScreenHeader` gains `mark` (`"landing" | "match" | "still"`);
     - new `tide-mark.tsx` (`TideMark`, decorative, CSS-only);
     - `google-maps-attribution.tsx` gains `CardLogoPull` (the logo's 10px pull on place cards);
     - `ChoiceScreen` takes `actions`, and `AccountActions` takes `lead`;
     - remove references to the old gradient primary, `radius-sm` and Bricolage.
   - **Exceptions:** Friends' Edit and Delete stay underlined text buttons (the one underline exception). The Who stepper's − and + sit side by side. The area dropdown is flat (solid, ring, no shadow, never glass).
   - Keep the existing bullets about the focus ring, theme and `components/bundle.*`, updated where they name Swipe it out's look.
2. **`## Current status`:** add a paragraph: "The Tide port (the design system restyle, one PR of 14 commits; spec in `.claude/features/tide/`) is built on `feat/tide`. Deploy: merge only, then the production request check (spec AT14)." Change the line "The design-system restyle ("Swipe it out": tokens, dark theme, Bricolage Grotesque) is shipped…" to say it was superseded by Tide.
3. **Later candidates:** remove "a celebratory results reveal (live-match D3)". Keep the rest.
4. **`## Product`:** no change, except where it calls the look "Swipe it out" (the product name stays).
5. **`## Next 16 gotchas`:** add one bullet: "Tailwind emits `duration-<number>` even with no theme value, and `@utility` classes only when used. Use `duration-(--dur-x)`, and confirm new arbitrary classes in the built CSS."

## Files
- Modify: `CLAUDE.md`

## Steps
1. Edit CLAUDE.md as above. Keep the surrounding structure and voice.
2. Run `npm run check`, `npm test` and `npm run build`.
3. Run the AT11 command check and paste the output in the notes:
   1. `git diff --name-only main...HEAD | grep -E '^(src/lib/|supabase/|scripts/|\.github/)|(^|/)actions\.ts$|/route\.ts$|session-view\.ts$|^next\.config\.ts$|^package(-lock)?\.json$|^\.env\.example$'`. Expected: no output.
   2. `git diff --name-only --diff-filter=M main...HEAD -- '*.test.ts'`. Expected: exactly `src/app/design-system-scan.test.ts`, `src/app/design-tokens.test.ts`, `src/app/s/[code]/views/match-popup-copy.test.ts`, `src/app/s/[code]/views/swipe-deck-constants.test.ts`, `src/app/shell/landing-shell.test.ts`, `src/app/shell/shell-pages.test.ts` and `src/app/shell/shell-scan.test.ts`.

## Tests
No new automated test. Run the AT25 source check:
- `grep -n "Tide" CLAUDE.md` shows the design-system heading and the current-status line;
- `grep -n "Figtree" CLAUDE.md` shows the font line;
- `grep -n "still called Swipe it out\|product is still called" CLAUDE.md` matches;
- `grep -n "reduce-transparency\|reduced transparency" CLAUDE.md` matches;
- `grep -n "gradient" CLAUDE.md` shows the mark-only rule;
- `grep -n "one primary\|one cobalt" CLAUDE.md` matches;
- `grep -n "celebratory results reveal" CLAUDE.md` returns nothing;
- `grep -n "Bricolage" CLAUDE.md` mentions it only as removed or superseded.

## Done when
- [ ] `npm run check`, `npm test` and `npm run build` pass (AT12)
- [ ] AT11 and AT25 command outputs recorded below
- [ ] One commit: `T14: CLAUDE.md for Tide`
- [ ] `Status:` set to `done`

## Out of scope
- The spec or plan status (the main session sets those).
- The PR itself (`/ship`). The PR body lists the manual checks M1–M12 and the M-BUILD and M-DIFF outputs from `plan.md`.

## Notes / blocked reason
Done. Also added to CLAUDE.md (per the caller): the reduced-motion press-scale rule (under Motion) and Turbopack's CSS output paths (in the Tailwind gotcha bullet).
AT11 (diffs against origin/main): command 1 printed nothing; command 2 printed exactly the 7 expected files (design-system-scan, design-tokens, match-popup-copy, swipe-deck-constants, landing-shell, shell-pages, shell-scan tests).
