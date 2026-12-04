# T04: Fields, pick tiles, LinkBox and the Google button

Feature: tide
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02 (the AT9 test compares with the primary Button's height)
Parallel group: C (with T03; separate worktrees only)
Covers: R34, R35, R36 (fields; the time selects are T10), R37, R17 (selected and focused tiles differ), AT9, AT13, AT19 and AT22 (manual)

## Goal
Port to Tide:
- text fields: pill single-line fields, a rounded textarea, a 1.5px `line-strong` border that turns `ink` on focus;
- pick tiles: sunken when off; raised with a 2px `ink` ring and the ✓ when on; spring press;
- the LinkBox well (link box and the nudge's copy fallback box);
- the Google button: 58px, Figtree `button` type, spring press, Google's colours and padding unchanged.

## Context to read first
- `CLAUDE.md`: *Design system* (Google's rules aren't style; no `className` props).
- `.claude/features/tide/spec.md`: R17, R34–R37, D3, AT9.
- `reference/components/TextField.md`, `PickTile.md`, `LinkBox.md` and `GoogleSignInButton.md`, and the matching `bundle.css` sections (reference only).
- `src/app/s/[code]/views/text-field.tsx`, `pick-tile.tsx`, `share-controls.tsx` and `nudge-button.tsx`; `src/app/account/views/google-button.tsx`.
- Must stay green unchanged:
  - `src/app/account/account-copy.test.ts` (Google button copy, the POST form, the G file hashes, password field rules);
  - `src/app/area-combobox.test.ts` (it reads only `area-combobox.tsx`, but `TextInput` renders inside it);
  - `src/app/s/[code]/views/picks-copy.test.ts`.

## Design (copied from plan.md)
- **`TextField` `<textarea>`:** `min-h-26 w-full resize-y rounded-md border-[1.5px] border-line-strong bg-surface-raised p-4 text-body text-ink placeholder:text-ink-muted transition-colors duration-(--dur-instant) ease-out focus:border-ink disabled:opacity-60` (104px minimum).
- **`TextInput` and `PasswordInput` `<input>`:** `min-h-12 w-full rounded-pill border-[1.5px] border-line-strong bg-surface-raised px-5 py-3 text-body text-ink placeholder:text-ink-muted transition-colors duration-(--dur-instant) ease-out focus:border-ink disabled:opacity-60`.
- Labels, help lines, the error (`text-body-sm text-danger`, `role="alert"`), `aria-*` and the `below` slot are unchanged.
- **`PickTile`:**
  - `base = "relative flex min-h-24 w-full flex-col items-start justify-between gap-3 rounded-md border-2 p-4 text-left text-ink transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100"`
  - `on = "border-ink bg-surface-raised"`; `off = "border-transparent bg-surface-sunken"`
  - The emoji span (`text-3xl leading-none`), the label span and the ✓ badge are unchanged. The badge is `absolute right-3 top-3 flex size-6 items-center justify-center rounded-pill bg-ink text-sm leading-none font-extrabold text-surface`.
- **LinkBox well:** `share-controls.tsx` `<p data-testid="share-link" …>` and `nudge-button.tsx` `<p data-testid="nudge-link" …>` both become `min-h-12 w-full select-all break-all rounded-md bg-surface-sunken p-4 text-body-sm text-ink`. Copy link, Share and Start keep their components. "Copied!" stays an instant text swap; add no animation (R34).
- **`GoogleButton`** `<button>`: `flex min-h-(--size-button) w-full items-center justify-center gap-[10px] rounded-pill border border-google-stroke bg-google-fill px-3 text-button text-google-text transition-transform duration-(--dur-press) ease-spring active:scale-96 motion-reduce:scale-100`.
  - It's never disabled, so there are no `disabled:` classes.
  - The `<img>` (`/google/g-logo.png`, 20 × 20.4, `alt=""`), the form, the hidden `next` input and the comment are unchanged.

## Files
- Modify: `src/app/s/[code]/views/text-field.tsx`, `src/app/s/[code]/views/pick-tile.tsx`, `src/app/s/[code]/views/share-controls.tsx`, `src/app/s/[code]/views/nudge-button.tsx`, `src/app/account/views/google-button.tsx`
- Create: `src/app/s/[code]/views/fields-tide.test.ts`, `src/app/account/views/google-button.test.ts`

## Steps
1. Write both test files and watch them fail.
2. Change the five components as designed. Class strings only, with no structure, prop or copy changes.
3. Run `npm run check`, `npm test` and `npm run build`.

## Tests
`src/app/s/[code]/views/fields-tide.test.ts` (source tests):
- **"R36: single-line fields are pills, the textarea is rounded"**:
  - `text-field.tsx` contains `rounded-pill` exactly twice (TextInput, PasswordInput) and `min-h-26` and `rounded-md` once each (textarea);
  - each of the three field class strings contains `border-[1.5px]`, `border-line-strong`, `bg-surface-raised`, `focus:border-ink`, `placeholder:text-ink-muted`, `duration-(--dur-instant)` and `disabled:opacity-60`;
  - the file contains no `border-2` and no `/duration-\d/`.
- **"R36: errors stay below, in danger, as alerts"**: `text-field.tsx` contains `role="alert" className="text-body-sm text-danger"` twice.
- **"R35/R17: tiles are sunken or raised with an ink ring, never cobalt"**:
  - `pick-tile.tsx` contains `min-h-24`, `rounded-md`, `border-2`, `active:scale-96`, `disabled:opacity-60`, `motion-reduce:scale-100`, `duration-(--dur-press) ease-spring`, `"border-ink bg-surface-raised"`, `"border-transparent bg-surface-sunken"` and `bg-ink`;
  - it doesn't match `/brand|bg-linear|from-|ring-/`.
- **"R34: the link well"**: `share-controls.tsx` and `nudge-button.tsx` each contain `rounded-md bg-surface-sunken p-4 text-body-sm text-ink`, and neither contains `px-4 py-3`.
- **"R34: Copy link and Share are secondary"**: `share-controls.tsx` contains `<SecondaryButton onClick={copy}` and `<SecondaryButton onClick={share}>`.

`src/app/account/views/google-button.test.ts` (AT9):
- **"AT9: as tall as the primary Button"**: extract the `primaryButton` literal from `src/app/s/[code]/views/ui.tsx` (`/const primaryButton =\s*"([^"]*)"/`) and take its `min-h-…` class. `google-button.tsx` contains that same class, which is `min-h-(--size-button)`.
- **"AT9: only Google's colours"**: every match of `/(?<![\w-])(?:bg|text|border|ring|fill|stroke|outline)-([a-z][\w-]*)/g` in `google-button.tsx` is either `google-*` or one of `text-button` and `text-google-text`. In practice the allowed set is `bg-google-fill`, `border-google-stroke`, `text-google-text` and `text-button`. Bare `border` has no hyphen, so it doesn't match.
- **"R37: Google's spacing and press"**:
  - the file contains `px-3`, `gap-[10px]`, `rounded-pill`, `text-button`, `active:scale-96` and `motion-reduce:scale-100`;
  - it contains none of `disabled`, `shadow-`, `bg-glass` or `bg-linear`.

Manual (PR):
- M7: a focused tile shows the 3px focus ring; a selected tile shows the ink ring and ✓.
- M10: "Continue with Google" matches "Sign in" in height, in both themes.
- M1 state 4: share before and after "Copied!", and with copy failed.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit: `T04: Fields, pick tiles, LinkBox and the Google button`
- [ ] `Status:` set to `done`

## Out of scope
- The time `<select>`s in `when-step.tsx` (T10).
- Moving Copy link, Share or Start into a bottom group (T09).
- The Google Maps logo and attribution (T05 adds only `CardLogoPull`).

## Notes / blocked reason
