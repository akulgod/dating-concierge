# T02: Deck key rules in core

Feature: desktop-shell
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT16, AT17, AT18, AT19, AT26 (unit parts)

## Goal
A pure, client-safe module `src/lib/core/deck-keys.ts` decides which key presses swipe and which repeated Enter keydowns must be suppressed, with unit tests. Nothing uses it yet (T03 and T04 wire it).

## Context to read first
- `CLAUDE.md` (`src/lib/core/` rules; "Client modules must never reach `node:crypto`")
- `src/app/s/[code]/views/swipe-deck.tsx` lines 222–229 (today's keydown handler)
- `src/lib/core/nav.ts` (style of a small client-safe core module)

## Design (copied from plan.md)
```ts
export const PASS_KEY = "ArrowLeft";
export const LIKE_KEY = "ArrowRight";
export type KeyPress = {
  key: string; repeat: boolean;
  altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean;
  isComposing?: boolean;
};
export type KeyTarget = { tagName?: string; isContentEditable?: boolean } | null | undefined;
export function isTypingTarget(target: KeyTarget): boolean;
export function swipeForKey(e: KeyPress, target: KeyTarget): "like" | "pass" | null;
export function isHeldEnter(e: { key: string; repeat: boolean }): boolean;
```
- `isTypingTarget`: true when `target?.isContentEditable === true`, or `target?.tagName` upper-cased is `INPUT`, `TEXTAREA` or `SELECT`; otherwise false (including `null`/`undefined`).
- `swipeForKey`: returns `null` if `e.repeat`, or any of `altKey`/`ctrlKey`/`metaKey`/`shiftKey`, or `e.isComposing === true`, or `isTypingTarget(target)`. Otherwise `"like"` for `LIKE_KEY`, `"pass"` for `PASS_KEY`, `null` for any other key.
- `isHeldEnter`: `e.repeat && e.key === "Enter"`. Space is deliberately excluded: browsers activate a button on Space's keyup, so a held Space clicks once anyway, and preventing its repeats risks cancelling that click.
- The module has no imports and no DOM globals (a `KeyboardEvent` and an `HTMLElement` satisfy the types structurally).
- Comments state the rules in plain words (why repeats and modifiers never swipe: a held key or Alt+Left, browser Back, would record passes that can't be undone). No spec/task IDs.

## Files
- Create: `src/lib/core/deck-keys.ts`
- Create: `src/lib/core/deck-keys.test.ts`

## Steps
1. Write `deck-keys.test.ts` with the cases below; create an empty module exporting stubs so it compiles; see the tests fail.
2. Implement.
3. `npm run check`, then the test file.

## Tests
`src/lib/core/deck-keys.test.ts` (use a helper `press(key, extra?)` building a `KeyPress` with all flags false):
- "the arrows swipe": `swipeForKey(press("ArrowRight"), null)` → `"like"`; `press("ArrowLeft")` → `"pass"`; `PASS_KEY === "ArrowLeft"`, `LIKE_KEY === "ArrowRight"`.
- "other keys never swipe": `"Enter"`, `" "`, `"ArrowUp"`, `"ArrowDown"`, `"Right"`, `"Left"`, `"a"`, `"Escape"` → `null`.
- "a modifier blocks the swipe": for each of `altKey`, `ctrlKey`, `metaKey`, `shiftKey` set true, both arrows → `null`; also all four together → `null`.
- "auto-repeat never swipes": `press("ArrowLeft", { repeat: true })` → `null`.
- "holding an arrow swipes once until released": simulate one keydown with `repeat: false` followed by 40 with `repeat: true` (≈ 2 s of auto-repeat), count non-null results → `1`; then one more `repeat: false` → the count becomes `2`. Do this for ArrowLeft (pass) and ArrowRight (like; the live-match case: the repeats must not swipe the next card).
- "typing targets never swipe": targets `{ tagName: "INPUT" }`, `{ tagName: "input" }`, `{ tagName: "TEXTAREA" }`, `{ tagName: "SELECT" }`, `{ tagName: "DIV", isContentEditable: true }` → `null` for both arrows; and `isTypingTarget` is true for each.
- "other targets still swipe": `{ tagName: "BUTTON" }`, `{ tagName: "BODY" }`, `{ tagName: "DIV" }`, `null`, `undefined` → ArrowRight gives `"like"`; `isTypingTarget` false for each.
- "composition never swipes": `press("ArrowRight", { isComposing: true })` → `null`.
- "only a repeated Enter is held": `isHeldEnter({ key: "Enter", repeat: true })` → true; `{ key: "Enter", repeat: false }` → false; `{ key: " ", repeat: true }` → false; `{ key: "ArrowLeft", repeat: true }` → false.
- "a held Enter activates once until released": one `{ key: "Enter", repeat: false }` then 40 `{ repeat: true }`; count those where `!isHeldEnter(e)` → `1`; a new non-repeat press → `2`.
- "client-safe": read the module source with `readFileSync`; it contains no `import ` statement, no `window.`, no `document.`, no `node:`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/deck-keys.test.ts` passes
- [ ] One commit on the feature branch: `T02: Deck key rules in core`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Wiring into the deck, Pass/Like or the pop-up (T03, T04). CLAUDE.md's core list (T08).

## Notes / blocked reason
