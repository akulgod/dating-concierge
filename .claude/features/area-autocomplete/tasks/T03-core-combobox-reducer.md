# T03: Core combobox keyboard reducer

Feature: area-autocomplete
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01
Parallel group: B (with T02)
Covers: AT20 (keyboard logic)

## Goal
A pure `comboKey` function that decides what each key does in the area combobox (ARIA combobox pattern, R17). The UI in T09 just applies its result.

## Context to read first
- `CLAUDE.md`
- `src/lib/core/match-queue.ts` and its test (a client reducer kept in core)
- WAI-ARIA APG "Combobox with listbox popup" (for background only; the rules below win)

## Design (copied from plan.md)
File `src/lib/core/combobox.ts`:
```ts
export type ComboState = { open: boolean; active: number | null; count: number };
export type ComboResult = { open: boolean; active: number | null; select: number | null; preventDefault: boolean };
export function comboKey(s: ComboState, key: string): ComboResult;
```
`count` is the length of the current suggestion list (which may be closed). Rules:
| key | condition | result |
|-----|-----------|--------|
| `ArrowDown` | open, count > 0 | active = `active === null ? 0 : (active + 1) % count`; preventDefault |
| `ArrowDown` | closed, count > 0 | open = true, active = 0; preventDefault |
| `ArrowUp` | open, count > 0 | active = `active === null ? count - 1 : (active - 1 + count) % count`; preventDefault |
| `Enter` | open and active !== null | select = active, open = false, active = null; preventDefault |
| `Enter` | otherwise | unchanged, no preventDefault (native submit) |
| `Escape` | open | open = false, active = null; preventDefault |
| `Tab` | open | open = false, active = null; no preventDefault |
| any other key, or a row above whose condition fails | | `{ open: s.open, active: s.active, select: null, preventDefault: false }` |

`select` is null except on Enter with an active option. The function doesn't mutate its input.

## Files
- Create: `src/lib/core/combobox.ts`, `src/lib/core/combobox.test.ts`

## Steps
1. Write the tests; see them fail (`npx vitest run src/lib/core/combobox.test.ts`).
2. Implement.
3. `npm run check`, `npm test`.

## Tests
File `src/lib/core/combobox.test.ts` (each case asserts the full `ComboResult`):
- "AT20: Down from none → 0": `{open:true, active:null, count:3}`, ArrowDown → `{open:true, active:0, select:null, preventDefault:true}`.
- "AT20: Down wraps": active 2, count 3 → active 0.
- "AT20: Up from none → last": active null, count 3 → active 2.
- "AT20: Up wraps": active 0, count 3 → active 2.
- "AT20: Down on a closed list reopens at 0": `{open:false, active:null, count:2}` → `{open:true, active:0, select:null, preventDefault:true}`.
- "Down/Up with count 0 do nothing": `{open:false, active:null, count:0}` → unchanged, no preventDefault.
- "Up on a closed list does nothing".
- "AT20: Enter on an active option selects without submitting": `{open:true, active:1, count:3}` → `{open:false, active:null, select:1, preventDefault:true}`.
- "AT20: Enter with no active option submits": `{open:true, active:null, count:3}` → unchanged, `select:null`, `preventDefault:false`; also when closed.
- "AT20: Escape closes and keeps the text": open → `{open:false, active:null, select:null, preventDefault:true}`; closed → no preventDefault.
- "AT20: Tab closes without selecting and doesn't block focus": open, active 1 → `{open:false, active:null, select:null, preventDefault:false}`.
- "other keys pass through": `"a"`, `"Home"`, `" "` → unchanged, no preventDefault.
- "does not mutate input": freeze the state object; no throw.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/combobox.test.ts` passes; `npm test` green
- [ ] One commit on the feature branch: `T03: Core combobox keyboard reducer`
- [ ] This file's `Status:` is `done` (or `blocked` with the reason below)

## Out of scope
- Any React code (T09).

## Notes / blocked reason
