# T07: Picks screen: PickTile and TextField

Feature: design-system
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02
Parallel group: C (alongside T04, T05, T06, T08)
Covers: AT16 (manual, plus the existing `picks-copy.test.ts`); AT8 state 4; AT9 (dark text box); AT13 (tiles, text box); AT17 (picks at 320px); R3, R14 (picks error)

## Goal
The picks screen follows `PickTile` and `TextField` (D7):
- **Unselected tile:** flat `surface-sunken`.
- **Selected tile:** `surface-raised` with a 2px `ink` ring and a ✓ badge.
- **No gradient on any tile.** Continue is the only gradient.
- **Text box:** `surface-raised` with a `line-strong` border that turns `ink` on focus.

Every string, aria attribute and behaviour is unchanged, and `picks-form.tsx` still owns every string (preferences AT35/AT36).

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*; never log preferences text)
- `.claude/features/design-system/spec.md`: D7, R3, R13, R14, R15, AT16, AT17
- `.claude/features/design-system/plan.md`: *UI: component ports* (the rules for every task, and the T07 section), decision P11
- `.claude/features/design-system/reference/components/PickTile.md`, `TextField.md`, and `bundle.css` (`.sio-pick*`, `.sio-field*`) as reference only
- `src/app/s/[code]/views/picks-form.tsx`, `picks.tsx`, **`picks-copy.test.ts` (must pass unmodified)**, `ui.tsx` (T02)
- `src/lib/core/picks-input.ts` (`MAX_TEXT_LENGTH`, `MIN_CHIPS`, `PicksState`). Read only; don't modify.

## Design (copied from plan.md)
**New `src/app/s/[code]/views/pick-tile.tsx`** (no `"use client"`; it is imported from the client `picks-form.tsx`):
- `export function PickTile({ emoji, label, selected, onToggle, ...rest }: { emoji: string; label: string; selected: boolean; onToggle: () => void } & Omit<ComponentProps<"button">, "className" | "children" | "onClick" | "type" | "aria-pressed">)`
- `<button type="button" {...rest} aria-pressed={selected} onClick={onToggle} className={`${base} ${selected ? on : off}`}>`, where:
  - `base` = `relative flex min-h-22 w-full flex-col items-start justify-between gap-2 rounded-md border-2 px-4 py-3 text-left text-ink transition-transform duration-120 ease-out active:scale-95 disabled:opacity-50 disabled:active:scale-100`
  - `on` = `border-ink bg-surface-raised`
  - `off` = `border-transparent bg-surface-sunken`
- Children, in this order:
  1. `<span aria-hidden className="text-3xl leading-none">{emoji}</span>`
  2. `<span className="text-row-title hyphens-auto wrap-break-word">{label}</span>`. At 320px a tile has about 94px of content width, and "Entertainment" needs hyphenation (P11).
  3. `{selected && <span aria-hidden className="absolute right-3 top-3 flex size-6 items-center justify-center rounded-pill bg-ink text-sm leading-none font-extrabold text-surface">✓</span>}`
- The accessible name stays the label alone: the emoji and ✓ are `aria-hidden`, and `aria-pressed` carries the selection.

**New `src/app/s/[code]/views/text-field.tsx`** (no `"use client"`):
- `export function TextField({ id, label, help, ...rest }: { id: string; label: ReactNode; help?: ReactNode } & Omit<ComponentProps<"textarea">, "className" | "id" | "aria-describedby">)`
- Markup:
  ```
  <div className="flex w-full flex-col gap-2 text-left text-ink">
    <label htmlFor={id} className="text-row-title">{label}</label>
    <textarea id={id} aria-describedby={help ? `${id}-help` : undefined} {...rest}
      className="min-h-12 w-full resize-y rounded-md border-2 border-line-strong bg-surface-raised px-4 py-3 text-body text-ink placeholder:text-ink-muted focus:border-ink disabled:opacity-50" />
    {help && <p id={`${id}-help`} className="text-body-sm text-ink-muted">{help}</p>}
  </div>
  ```
- No strings of its own. The 3px focus ring comes from the global `:focus-visible` rule (T01).
- Neither new file may contain `OpenAI`, `AI`, `processed`, `stored` or `thrown away`, comments included.

**`picks-form.tsx`:** the state, `toggle`, `useActionState`, hidden inputs and `CHIPS` are byte-identical. The `label: "…"` literals stay in this file, in order.
- **Imports:** add `PickTile` from `./pick-tile` and `TextField` from `./text-field`. Delete `chipBase`, `chipOff` and `chipOn`.
- **Form:** `<form action={formAction} className="flex w-full flex-col gap-6">`.
- **Group `div`:** unchanged (`role="group" aria-label="Categories" className="grid grid-cols-2 gap-3 sm:grid-cols-3"`). Each tile is `<PickTile key={id} emoji={emoji} label={label} selected={selected.has(id)} disabled={pending} onToggle={() => toggle(id)} />`. Keep the `const on = …` local if it's simpler.
- **Hint:** `<p aria-live="polite" className="text-body-sm text-ink-muted">`. The text expression is unchanged.
- **Text box:**
  ```
  <TextField
    id="picks-text"
    name="text"
    label="Anything specific? (optional)"
    help="The other person never sees what you type."
    value={text}
    onChange={(e) => setText(e.target.value)}
    maxLength={MAX_TEXT_LENGTH}
    rows={2}
    placeholder="e.g. bowling, pottery, something cosy"
    disabled={pending}
  />
  ```
  This keeps `id="picks-text-help"` on the helper and `aria-describedby="picks-text-help"` on the textarea.
- **Continue:** `PrimaryButton` unchanged.
- **Error:** `<p role="alert" className="text-body-sm text-danger">{state.error}</p>`, still after Continue.

**`picks.tsx`:** keep `<div className="flex w-full flex-col items-center gap-6" data-view="picks">`. Inside it, `<ScreenHeader emoji="✨" title="What are you up for?" subtitle="Pick at least 3. You'll only swipe on a handful of ideas." />` (import `ScreenHeader` instead of `Emoji`), then `<PicksForm code={code} />`.

## Files
- Create: `src/app/s/[code]/views/pick-tile.tsx`, `src/app/s/[code]/views/text-field.tsx`
- Modify: `src/app/s/[code]/views/picks-form.tsx`, `src/app/s/[code]/views/picks.tsx`

## Steps
1. Run `npx vitest run "src/app/s/[code]/views/picks-copy.test.ts"` first: it passes on `main`, and it must still pass, unmodified, at the end.
2. Create `pick-tile.tsx` and `text-field.tsx`, then port `picks-form.tsx` and `picks.tsx`.
3. Run the tests, check and build, then the grep checks.
4. Run the manual checks.

## Tests
- **Existing, unmodified:** `src/app/s/[code]/views/picks-copy.test.ts` passes (AT35 text, label, banned words; R2 label order; `maxLength={MAX_TEXT_LENGTH}`). `git diff main -- ':(literal)src/app/s/[code]/views/picks-copy.test.ts'` is empty.
- **Grep checks** (`V='src/app/s/[code]/views'`):
  - `grep -nE '(pink|orange|text-white|foreground|red-|gradient)' "$V/picks-form.tsx" "$V/picks.tsx" "$V/pick-tile.tsx" "$V/text-field.tsx"` prints nothing. That proves no gradient on tiles.
  - `grep -nE 'OpenAI|\bAI\b|processed|stored|thrown away' "$V/pick-tile.tsx" "$V/text-field.tsx"` prints nothing.
  - `grep -c 'aria-pressed={selected}' "$V/pick-tile.tsx"` prints 1. `grep -c 'role="group" aria-label="Categories"' "$V/picks-form.tsx"` prints 1.

**Manual checks** (list them in the PR; local Supabase plus `npm run dev`; open a fresh session's picks screen):
1. **AT16, tiles:** select Food & drink and Culture. Check in light and dark:
   - unselected tiles are `surface-sunken` with no visible border;
   - selected tiles are `surface-raised` with a 2px `ink` ring and a round `ink` ✓ badge top-right with a `surface`-coloured tick;
   - every tile shows its emoji top-left and its label in 17px bold;
   - each tile is at least 88px tall (DevTools);
   - no tile uses the brand gradient, and Continue is the only gradient.
2. **AT16, layout:** at 375px the grid is two columns, and at 1280px three, 12px apart.
3. **AT16, focus versus selection:** Tab onto an unselected tile next to a selected one. The focused tile shows the 3px `focus` ring with a 2px gap. The selected one shows the 2px `ink` ring and ✓. They are clearly different.
4. **AT17 (picks):** at 320px wide there's no horizontal scroll, and "Entertainment" stays inside its tile (hyphenated if needed). Nothing overlaps the ✓ badge.
5. **AT16, text box, and AT9:**
   - The box is `surface-raised` with a 2px `line-strong` border, and its placeholder is `ink-muted`.
   - Click into it: the border turns `ink` and the 3px focus ring shows.
   - The label is above and the helper line below.
   - In dark mode the box background is dark, and the caret and placeholder are readable.
6. **AT16, error:** stop local Supabase (`npx supabase stop`), select 3 tiles, type text and tap Continue. "Something went wrong. Try again?" shows below the form in `danger`, and the typed text is still there. Restart Supabase afterwards.
7. **Preferences AT36 still holds:** Tab to a tile and press Space, then Enter: each toggles it. VoiceOver or NVDA announces "Food & drink, toggle button, pressed / not pressed".
8. **Preferences AT35 and the limit:** the helper reads exactly "The other person never sees what you type.", and the box is labelled "Anything specific? (optional)". Pasting 250 characters leaves 200.
9. **AT8 state 4:** with nothing selected, the hint reads "Pick 3 more" in `ink-muted` 14px.
   - With 3 selected, the hint is gone and Continue is enabled. With all 6 selected, the layout holds.
   - While pending, Continue reads "Picking your cards…" and the tiles and box are at 50% opacity.

## Done when
- [ ] `npx vitest run "src/app/s/[code]/views/picks-copy.test.ts"` passes, and the test file is unmodified
- [ ] `npm test`, `npm run check` and `npm run build` pass
- [ ] All grep checks above pass
- [ ] One commit on the feature branch: `T07: Picks screen: PickTile and TextField`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any copy, `CHIPS`, `MIN_CHIPS`/`MAX_TEXT_LENGTH`, `submitPicks` or `src/lib/` change.
- A `multiline={false}` input variant, or a `className` prop.
- `ui.tsx` (T02/T09).

## Notes / blocked reason

No deviations. picks-copy.test.ts exists only on this branch (not on main), so the `git diff main` check shows it as new; it is unmodified versus HEAD. Manual checks 1-9 are left for the PR (cloud session cannot show UI). check emits 2 pre-existing lint warnings from the reference bundle.js.
