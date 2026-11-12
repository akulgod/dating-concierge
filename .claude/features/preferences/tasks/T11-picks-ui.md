# T11: Picks screen UI, share button and join copy

Feature: preferences
Status: done
Model: sonnet
Depends on: T10
Parallel group: G (sequential)
Covers: AT3, AT22 (UI paste), AT35, AT36; AT1 (screen contents, verified end-to-end in T13)

## Goal
A playful, mobile-first picks screen (`PicksView`) with 6 toggle chips, an optional text box and Continue, wired to `submitPicks`. The share screen's button reads "Pick what you're into" and the join screen has the new sub-line. The view isn't routed yet (T12 adds it to `page.tsx`).

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: guard rapid input with refs; views in their own files)
- `src/app/s/[code]/views/ui.tsx`, `share.tsx`, `share-controls.tsx`, `join.tsx`, `activity-card.tsx` (`GRADIENTS`)
- `src/app/start-button.tsx` (`useActionState` pattern)
- `src/app/s/[code]/actions.ts` (`submitPicks`, T10), `src/lib/core/picks-input.ts` (`PicksState`, `MIN_CHIPS`, `MAX_TEXT_LENGTH`), `src/lib/core/categories.ts`
- `.claude/features/preferences/spec.md`: R1–R4, R28, *Proposed copy*, AT1, AT3, AT22, AT35, AT36

## Design (copied from plan.md)
`src/app/s/[code]/views/picks.tsx` (server component):
- `export function PicksView({ code }: { code: string })`
- `<div className="flex w-full flex-col items-center gap-6" data-view="picks">`
- `<Emoji>✨</Emoji>`
- `h1` "What are you up for?"
- `p` "Pick at least 3. You'll only swipe on a handful of ideas."
- `<PicksForm code={code} />`

`src/app/s/[code]/views/picks-form.tsx` (`"use client"`):
- `CHIPS: readonly { id: Category; emoji: string; label: string }[]`, in this order:
  🍜 Food & drink (`food-drink`) · 🍿 Entertainment (`entertainment`) · 🎳 Active (`active`) · 🌳 Outdoors (`outdoors`) · 🎭 Culture (`culture`) · ☕ Chill (`chill`).
- State: `selected: Set<Category>`. Toggling builds a new Set.
- `const [state, formAction, pending] = useActionState<PicksState, FormData>(submitPicks.bind(null, code), { error: null })`.
- `<form action={formAction} className="flex w-full flex-col gap-5">` containing:
  - **Chips:** a group (`role="group" aria-label="Categories"`) in a grid, `grid-cols-2 sm:grid-cols-3 gap-3`. Each chip is a `<button type="button" aria-pressed={on} disabled={pending} onClick={toggle}>`: emoji in `<span aria-hidden>`, then the label. Off: `rounded-2xl border-2 border-foreground/15 px-4 py-3 font-semibold`. On: the gradient `bg-gradient-to-r from-pink-500 to-orange-400 text-white border-transparent`. Add `transition active:scale-95` and a visible focus ring (`focus-visible:ring-2`). Native buttons toggle on Space and Enter (AT36).
  - For each selected chip, `<input type="hidden" name="category" value={id} />`.
  - **Hint:** `<p aria-live="polite" className="text-sm text-foreground/60">` showing `Pick ${3 - n} more` while `n < 3` (so "Pick 3 more", "Pick 2 more", "Pick 1 more"), and nothing (empty) at 3 or more.
  - **Text:** `<label htmlFor="picks-text">Anything specific? (optional)</label>`, `<textarea id="picks-text" name="text" maxLength={MAX_TEXT_LENGTH} rows={2} placeholder="e.g. bowling, pottery, something cosy" aria-describedby="picks-text-help" disabled={pending}>`, `<p id="picks-text-help" className="text-sm text-foreground/60">The other person never sees what you type.</p>`. That is the **only** helper text (R28).
  - **Continue:** `<PrimaryButton type="submit" disabled={n < MIN_CHIPS || pending}>{pending ? "Picking your cards…" : "Continue"}</PrimaryButton>`. Add disabled styling only if `PrimaryButton` lacks it. Don't add a `className` prop to `PrimaryButton`; if needed, add `disabled:opacity-50` to the shared `primaryButton` string in `ui.tsx` (one-line change; note it).
  - **Error:** `{state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}`.
- Nothing on this screen may contain "OpenAI", "AI", "processed", "stored" or "thrown away" (D8, R28). Use exactly the copy above.
- The text is never pre-filled from the server and never shown again (R8).

`share-controls.tsx`: add a prop `startLabel = "Start swiping"`, used as the `PrimaryLink` text. The href is unchanged: `/s/${code}?swipe=1`.
`share.tsx`: `<ShareControls code={code} startLabel="Pick what you're into" />`.
`join.tsx`: the sub-line becomes `Pick what you&apos;re into, swipe a few ideas; you&apos;ll only see what you <em>both</em> like.`

## Files
- Create: `src/app/s/[code]/views/picks.tsx`, `src/app/s/[code]/views/picks-form.tsx`, `src/app/s/[code]/views/picks-copy.test.ts`
- Modify: `src/app/s/[code]/views/share-controls.tsx`, `src/app/s/[code]/views/share.tsx`, `src/app/s/[code]/views/join.tsx` (and, if needed, one line in `ui.tsx`)

## Steps
1. Write `picks-copy.test.ts` (below) and watch it fail.
2. Build `picks-form.tsx` and `picks.tsx`; update share-controls, share and join.
3. `npm test`, `npm run check`, `npm run build`.

## Tests
`src/app/s/[code]/views/picks-copy.test.ts`. A static copy guard: read the two source files with `node:fs` (`readFileSync(new URL("./picks-form.tsx", import.meta.url))`, and the same for `picks.tsx`).
- "AT35: the only helper text is the reassurance line": `picks-form.tsx` contains `"The other person never sees what you type."` exactly once.
- "AT35: no processing disclosure": neither file matches `/OpenAI|\bAI\b|processed|stored|thrown away/`. Check string literals and JSX text; comments included is fine, so keep comments free of these words too.
- "AT35: the box is labelled optional": `picks-form.tsx` contains `"Anything specific? (optional)"`.
- "R2: six chips in spec order": `picks-form.tsx` contains the 6 labels in order (indexOf increasing).
- "R4: maxLength uses MAX_TEXT_LENGTH": `picks-form.tsx` contains `maxLength={MAX_TEXT_LENGTH}`.

**Manual checks** (list in the PR; run once T12 routes the view. A cloud session can't show UI, so these are for the user locally):
1. **AT3:** on the picks screen, select 2 chips. Continue is disabled and the hint reads "Pick 1 more". Select a 3rd: Continue is enabled and the hint is gone. Deselect one: disabled again, "Pick 1 more".
2. **AT35:** the box label reads "Anything specific? (optional)". The only helper text under it reads exactly "The other person never sees what you type." Nothing on the screen mentions OpenAI, AI, processing or storage. No step in the whole flow asks for a name, email, phone or location.
3. **AT36:** using only the keyboard, Tab to a chip and press Space: it toggles. Press Enter: it toggles. With VoiceOver or NVDA, the chip is announced as a toggle button, "pressed" or "not pressed".
4. **AT22 (UI):** paste 250 characters into the box; it holds 200.
5. While submitting, the button reads "Picking your cards…", and chips and the box are disabled. Double-tapping Continue sends one submission.
6. On a 375 px-wide viewport, the chips sit in 2 columns, nothing overflows, and the Continue button is reachable without zooming.

## Done when
- [ ] `npx vitest run "src/app/s/[code]/views/picks-copy.test.ts"` passes
- [ ] `npm test`, `npm run check` and `npm run build` pass
- [ ] One commit on the feature branch: `T11: Picks screen UI, share button and join copy`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Adding `picks`/`waiting_picks` to `page.tsx`, and the waiting-for-picks view (T12).
- Any change to swipe or results screens. Any new dependency (no component or animation library).
- A `deckBuilt` prop on `ShareView` or `JoinView` to keep the old labels for legacy sessions. The user accepted the copy mismatch for up to 7 days (U4); the new copy applies to every session.

## Notes / blocked reason

- Touched `ui.tsx` (one line): added `disabled:opacity-50` to the shared `primaryButton` string, as the task allowed.
- Not routed yet; T12 adds `picks` to `page.tsx`. Manual UI checks 1-6 above still need the user locally.
