# T04: MatchPopup component

Feature: live-match
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT1 (copy), AT15 (structure), AT16 (motion classes), AT24 (scan)

## Goal
A self-contained "It's a match!" modal in `src/app/s/[code]/views/match-popup.tsx`, built only from existing design-system components and tokens, plus a source-text test pinning its copy and accessibility hooks. Nothing renders it yet (T05 wires it in).

## Context to read first
- `CLAUDE.md` (Design system section: tokens only, components, focus, "Never use … opacity-faded text or `dark:`", `picks-copy.test.ts` pattern)
- `.claude/features/live-match/spec.md` (R7, R9, R10, *Proposed copy*, A1, A2, D4, D5)
- `.claude/features/design-system/reference/brand-book.md` (Colour, Type, Shape and elevation)
- `src/app/s/[code]/views/ui.tsx` (`ScreenHeader` with `size="hero"` and `level`, `PrimaryButton`)
- `src/app/s/[code]/views/activity-card.tsx` (`categoryArt`)
- `src/app/s/[code]/views/results.tsx` (art tile classes to mirror)
- `src/app/s/[code]/views/picks-copy.test.ts` (source-text test style)
- `src/app/design-system-scan.test.ts` (what the scan rejects)

Existing pieces you use (all on this branch): `ScreenHeader({ title, emoji?, subtitle?, size?: "screen" | "hero", level?: 1 | 2 })` and `PrimaryButton` (button props minus `className`) from `./ui`; `categoryArt(category: string): string` from `./activity-card`; `type DeckActivity` from `@/lib/db/swipes`. Tokens used are defined in `src/app/globals.css`: `surface`, `surface-raised`, `ink`, `ink-muted`, `line`, `rounded-card`, `rounded-tile`, `text-body`, `text-body-sm`, `--shadow-card`.

## Design (copied from plan.md)
`"use client"`. 
```ts
export function MatchPopup({ activity, isLast, onDismiss }: { activity: DeckActivity; isLast: boolean; onDismiss: () => void }): JSX.Element;
```
- Copy constants at the top of the file, used as written (string literals, so JSX needs no `&apos;`):
  - `const HEADING = "It's a match!";`
  - `const FOOTNOTE = "They'll see it when you're both done.";`
  - `const KEEP_SWIPING = "Keep swiping";`
  - `const KEEP_GOING = "Keep going";`
  - The accessible name: `` const announcement = `It's a match! You both said yes to ${activity.title}.`; ``
- Element: native `<dialog ref={ref} aria-label={announcement} onCancel={(e) => { e.preventDefault(); onDismiss(); }} className={…}>`.
  - `useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => { if (d?.open) d.close(); }; }, []);` The caller keys the component by activity id, so each pop-up is a fresh mount.
- Dialog classes (exactly): `m-auto w-[calc(100%-3rem)] max-w-sm rounded-card bg-surface-raised p-6 text-center text-ink shadow-(--shadow-card) ring-1 ring-line backdrop:bg-surface motion-safe:transition-[opacity,scale] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:scale-95 motion-safe:starting:opacity-0`
  - Solid `surface` backdrop (no faded scrim, A1); `surface-raised` sheet with the 1px `line` ring and `shadow-card` (A1); the button is the only gradient (A2).
  - Motion (R10): 200 ms fade + scale entrance via `@starting-style` (`starting:`), only under `motion-safe`. Closing is instant. No keyframes, no `animate-*`, no edits to `globals.css`.
- Children, in one `<div className="flex flex-col items-center gap-6">`:
  1. `<ScreenHeader emoji="🎉" title={HEADING} size="hero" level={2} />` (`display` type; the emoji is already `aria-hidden` there).
  2. `<span aria-hidden className={`flex size-24 items-center justify-center rounded-tile text-6xl leading-none ${categoryArt(activity.category)}`}>{activity.emoji}</span>`
  3. `<p className="text-body text-ink">You both said yes to <span className="font-bold">{activity.title}</span>.</p>`
  4. `<p className="text-body-sm text-ink-muted">{FOOTNOTE}</p>`
  5. `<PrimaryButton type="button" autoFocus onClick={onDismiss}>{isLast ? KEEP_GOING : KEEP_SWIPING}</PrimaryButton>`
- Escape → `cancel` → `onDismiss()`. Focus lands on the button on open. No auto-dismiss, no timers (D4). No sound, vibration or confetti.
- Comment at the top: live-match R7–R10; shown only to the person whose own like completed the match; nothing about the other person's progress.

## Files
- Create: `src/app/s/[code]/views/match-popup.tsx`, `src/app/s/[code]/views/match-popup-copy.test.ts`

## Steps
1. Write `match-popup-copy.test.ts` (cases below); see it fail (file missing).
2. Implement `match-popup.tsx`.
3. `npm run check`, `npm test` (the existing `design-system-scan.test.ts` now scans the new file).

## Tests
File `src/app/s/[code]/views/match-popup-copy.test.ts`; read the source with `readFileSync(new URL("./match-popup.tsx", import.meta.url), "utf8")` as in `picks-copy.test.ts`.
- "AT1: copy as written": the source contains each of `"It's a match!"`, `"They'll see it when you're both done."`, `"Keep swiping"`, `"Keep going"`, `` `It's a match! You both said yes to ${activity.title}.` `` and `You both said yes to <span`; each of the first four appears exactly once.
- "AT1/R7: hero header with the 🎉 lead": contains `emoji="🎉"` and `size="hero"`.
- "R7: art tile and one primary button": contains `categoryArt(activity.category)`; `PrimaryButton` appears exactly once as a JSX element (`<PrimaryButton` count 1); no `SecondaryButton`.
- "AT15: modal, Escape, focus, label": contains `showModal()`, `onCancel`, `preventDefault()`, `autoFocus`, `aria-label={announcement}`.
- "AT16/R10: motion only under motion-safe and at most 200 ms": contains `motion-safe:duration-200`; does not match `/duration-(?:[3-9]\d\d|\d{4,})/`; does not match `/animate-|@keyframes|confetti|vibrate|new Audio/`; every `transition` / `starting:` class in the source is prefixed `motion-safe:` (regex: no match for `/(?<!motion-safe:)(?:transition-\[|starting:)/`).
- "D4: never auto-dismisses": does not match `/setTimeout|setInterval/`.
- "A1/D5: tokens only": contains `backdrop:bg-surface`, `bg-surface-raised`, `ring-line`, `shadow-(--shadow-card)`; does not match `/dark:|text-ink\/|bg-surface\/|opacity-\d/` except inside `starting:opacity-0` (test: strip `motion-safe:starting:opacity-0` before matching `/opacity-\d/`).
- AT24 (automated): `npx vitest run src/app/design-system-scan.test.ts` passes with the new file present (no new test needed).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run "src/app/s/[code]/views/match-popup-copy.test.ts" src/app/design-system-scan.test.ts` passes; `npm test` passes
- [ ] One commit on the feature branch: `T04: MatchPopup component`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Rendering it from `SwipeDeck`, focus return to the deck, the queue (T05, T03).
- Any change to `globals.css`, tokens, the design snapshot, `ui.tsx`, `activity-card.tsx` or `results.tsx` (D5, R13).

## Notes / blocked reason
