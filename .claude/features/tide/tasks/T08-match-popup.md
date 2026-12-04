# T08: Live-match pop-up

Feature: tide
Status: done
Model: sonnet
Depends on: T07 (the still mark), T05 (art utilities, already in `categoryArt`)
Parallel group: E
Covers: R3 (sheet shadow, A16), R13, R15 (still mark), R46, D7, D8, AT7 (pop-up), AT26 (pop-up has no emoji), AT16 and AT21 (manual)

## Goal
The live-match pop-up is a Tide sheet:
- solid `surface-raised`, `radius-card` and `shadow-card`, with no `line` ring, on an opaque `surface` backdrop;
- led by the still 88px Tide mark instead of 🎉 (D7);
- it fades and scales in over `dur-instant` on `ease-out` (D8), and closes instantly;
- no animation under reduced motion.

Copy, focus, Escape and never auto-dismissing are unchanged.

## Context to read first
- `CLAUDE.md`: *Next 16 gotchas* ("Live match reads one card of the other person"; `"use client"` for `on*`).
- `.claude/features/tide/spec.md`: R46, D7, D8, A14, A16, AT7 (the `match-popup-copy.test.ts` bullet), AT21. Live-match R10/AT16 (entrance and exit ≤ 200ms, none under reduced motion) still hold.
- `src/app/s/[code]/views/match-popup.tsx`, `match-popup-copy.test.ts`, `tide-mark.tsx` and `ui.tsx` (`ScreenHeader` with `mark`, from T07).
- Must stay green unchanged: `place-card-privacy.test.ts` "AT39/R31: pop-up" (no `PlacePhoto`, no `<img>` in the pop-up), `swipe-privacy.test.ts`.

## Design (copied from plan.md)
- `<dialog>` class: `m-auto w-[calc(100%-3rem)] max-w-(--size-column) rounded-card bg-surface-raised p-6 text-center text-ink shadow-(--shadow-card) backdrop:bg-surface motion-safe:transition-[opacity,scale] motion-safe:duration-(--dur-instant) motion-safe:ease-out motion-safe:starting:scale-95 motion-safe:starting:opacity-0`
  - removed: `max-w-sm`, `ring-1 ring-line`, `motion-safe:duration-200`;
  - added: `max-w-(--size-column)`, `motion-safe:duration-(--dur-instant)`.
- There are no exit styles, so closing stays instant (≤ 200ms).
- Header: `<ScreenHeader mark="still" title={HEADING} size="hero" level={2} />`, with no `emoji`. Nothing animates inside: the still mark has no animation, and only `mark="match"` adds the rising title.
- The art tile `<span aria-hidden className={`flex size-24 items-center justify-center rounded-tile text-6xl leading-none ${categoryArt(activity.category)}`}>` is unchanged (it now gets Tide art from `categoryArt`).
- The sentence, footnote, the one `PrimaryButton` (`autoFocus`, `onClick={onDismiss}`), `showModal()`, `onCancel` and the `aria-label` are unchanged.

## Files
- Modify: `src/app/s/[code]/views/match-popup.tsx`, `src/app/s/[code]/views/match-popup-copy.test.ts`

## Steps
1. Amend the test (below) and watch it fail.
2. Change the two lines in `match-popup.tsx`.
3. Run `npm run check`, `npm test` and `npm run build`.
4. `npm run dev`. In a pair, like a card the other already liked. Check the entrance in the Animations panel (about 120ms) and with reduced motion (instant), Escape, and focus back on Like. Record what you saw in the notes.

## Tests
`src/app/s/[code]/views/match-popup-copy.test.ts` (amend). Keep "AT1: copy as written", "R7: art tile and one primary button", "AT15: modal, Escape, focus, label" and "D4: never auto-dismisses" unchanged.
- Replace **"AT1/R7: hero header with the party lead"** with **"D7: hero header led by the still mark"**:
  - src contains `mark="still"` and `size="hero"`;
  - it doesn't contain `emoji=`, `mark="match"`, `mark="landing"` or `🎉`.
- Replace **"AT16/R10: motion only under motion-safe and at most 200 ms"** with **"D8/AT16: the entrance is dur-instant, under motion-safe only"**:
  - src contains `motion-safe:duration-(--dur-instant)` and `motion-safe:ease-out`;
  - it doesn't match `/duration-\d/` (no numeric durations at all) and doesn't contain `duration-[`;
  - keep `expect(src).not.toMatch(/animate-|@keyframes|confetti|vibrate|new Audio/)`;
  - keep `expect(src).not.toMatch(/(?<!motion-safe:)(?:transition-\[|starting:)/)`.
  - Also read `globals.css` and assert `--dur-instant: 120ms` (≤ 200ms) is defined.
- Replace **"A1/D5: tokens only"** with **"A14/A16: the Tide sheet"**:
  - src contains `backdrop:bg-surface`, `bg-surface-raised`, `rounded-card` and `shadow-(--shadow-card)`;
  - it doesn't match `/ring-|bg-glass|backdrop-blur/`;
  - keep the existing stripped check (`dark:`, `text-ink/`, `bg-surface/`, `opacity-\d` after removing `motion-safe:starting:opacity-0`).

Manual (PR): M9 (AT21) and the pop-up line of M4 (AT16).

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] Browser check recorded in the notes
- [ ] One commit: `T08: Live-match pop-up`
- [ ] `Status:` set to `done`

## Out of scope
- The match queue, `handleSwipe`, or when the pop-up shows (live-match rules unchanged).

## Notes / blocked reason
Browser check (step 4) not run: no dev server or Docker in this session. Left for the manual PR checks M9 and M4.
