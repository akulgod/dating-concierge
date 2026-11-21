# T08: Client suggestion controller

Feature: area-autocomplete
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02
Parallel group: C (with T04)
Covers: AT1, AT2, AT3, AT4 (client), AT7, AT9 (client), AT12, AT16, AT17 (client), AT18, AT26

## Goal
A framework-free, dependency-injected controller `createAreaSuggester` and a fetch adapter `makeSuggestFetch`. Together they implement debounce, cancellation, stale-response dropping, the request cap, the failure stop, the picked place ID and the live-region text. The React hook in T09 only wires them.

## Context to read first
- `CLAUDE.md` (*Guard rapid client input with refs*; flows are DI and free of `server-only`/DB imports; analytics rules)
- `src/lib/core/area-suggest.ts` (T02: constants, `suggestableText`, `fillTextFor`, `announceCount`, `SuggestReplySchema`, `AreaSuggestion`)
- `src/lib/flows/record-swipe.test.ts` (DI test style)
- Vitest fake timers (`vi.useFakeTimers()`, `vi.advanceTimersByTimeAsync`)

## Design (copied from plan.md)
File `src/lib/flows/area-suggest-client.ts` (no React, no `server-only`, no DB, no logging):
```ts
export type SuggestFetchResult = { kind: "ok"; suggestions: AreaSuggestion[] } | { kind: "failed" };
export type SuggestFetch = (text: string, signal: AbortSignal) => Promise<SuggestFetchResult>;
export type SuggestSnapshot = { list: AreaSuggestion[]; open: boolean; announcement: string; placeId: string | null };
export type AreaSuggester = {
  input(text: string): void;
  select(index: number): string | null;
  setOpen(open: boolean): void;
  setDisabled(disabled: boolean): void;
  snapshot(): SuggestSnapshot;
  dispose(): void;
};
export function createAreaSuggester(deps: {
  fetchSuggestions: SuggestFetch;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  onChange(s: SuggestSnapshot): void; // a fresh object after every state change
}): AreaSuggester;
export function makeSuggestFetch(f: typeof fetch): SuggestFetch;
```
State:
- `list` (≤ 5), `open`, `announcement` (initially `""`), `placeId` (null);
- `shownFor` (the text whose answer is in `list`, or null);
- `sent` (requests sent), `failures` (consecutive);
- `stopped`, `disabled`, `timer`, `inflight` (`{ id, controller } | null`), `seq`.

The initial snapshot is `{ list: [], open: false, announcement: "", placeId: null }`.

**`input(text)`**
1. `placeId = null`.
2. Clear the timer; abort `inflight` (an abort never counts as a failure); `seq++`.
3. `t = suggestableText(text)`. If `t === null` or `stopped` or `disabled`: `list = []`, `open = false`, `shownFor = null`, `announcement = ""`; emit; return.
4. If `t === shownFor`: emit and return (no refetch; the list is kept).
5. Otherwise keep `list` and `open` unchanged and emit. Schedule `send(t)` with `setTimer(…, SUGGEST_DEBOUNCE_MS)`.

**`send(t)`** (when the timer fires)
1. If `sent >= SUGGEST_MAX_REQUESTS`: `stopped = true`; `list = []`, `open = false`, `shownFor = null`, `announcement = ""`; emit; return.
2. `sent++`; `id = seq`; `controller = new AbortController()`; `inflight = { id, controller }`.
3. `result = await fetchSuggestions(t, controller.signal)` in try/catch. A rejection is `{ kind: "failed" }`, unless `controller.signal.aborted`.
4. If `id !== seq` or `controller.signal.aborted`, drop the result (no state change, no emit). Otherwise clear `inflight`.
5. `ok`: `failures = 0`; `list = result.suggestions.slice(0, SUGGEST_LIMIT)`; `shownFor = t`; `open = list.length > 0`; `announcement = announceCount(list.length)`; emit.
6. `failed`: `failures++`; `list = []`; `open = false`; `shownFor = null`; `announcement = ""`. If `failures >= SUGGEST_MAX_FAILURES`, set `stopped = true`. Emit.

**`select(i)`**: return null if `!open` or `i` is out of range, or `fillTextFor(list[i])` is null. Otherwise:
- `placeId = list[i].placeId`;
- clear the timer and abort `inflight`; `seq++`;
- `list = []`, `open = false`, `shownFor = fill`, `announcement = ""`;
- emit; return `fill`.

**`setOpen(false)`**: `open = false`, `announcement = ""`; keep `list`; emit. **`setOpen(true)`**: only if `list.length > 0` → `open = true`, `announcement = announceCount(list.length)`; emit.

**`setDisabled(d)`**: `disabled = d`. If `d`: clear the timer, abort, `seq++`, `list = []`, `open = false`, `shownFor = null`, `announcement = ""`; emit.

**`dispose()`**: clear the timer, abort, `seq++`; no emit afterwards, ever.

**`makeSuggestFetch(f)`** returns `async (text, signal) =>`:
- one call `f(AREA_SUGGEST_PATH, { method: "GET", headers: { [AREA_TEXT_HEADER]: encodeURIComponent(text) }, signal, cache: "no-store", credentials: "omit" })`;
- `res.status !== 200` → `{ kind: "failed" }`;
- `await res.json()` throws → `failed`;
- `SuggestReplySchema.safeParse` fails → `failed`;
- `data.unavailable === true` → `failed`;
- else `{ kind: "ok", suggestions: data.suggestions }`.

A rejection from `f` (including `AbortError`) propagates. Nothing is logged.

## Files
- Create: `src/lib/flows/area-suggest-client.ts`, `src/lib/flows/area-suggest-client.test.ts`

## Steps
1. Write the tests; see them fail.
2. Implement.
3. `npm run check`, `npm test`.

## Tests
File `src/lib/flows/area-suggest-client.test.ts`. Use `vi.useFakeTimers()` and build the controller with `setTimer: (fn, ms) => setTimeout(fn, ms)` and `clearTimer: (h) => clearTimeout(h as never)`.
- A fake `fetchSuggestions` records `(text, signal)` and returns a promise the test resolves by hand (a deferred), so ordering is controlled.
- `onChange` pushes snapshots to an array.
- `S(n)` makes `n` valid suggestions (`main: "Koregaon Park"`, `secondary: "Pune, India"`, placeIds `P1…`).
- `typeEach(s, text)` calls `s.input` with each prefix of `text`.

- "AT1: none at Ko, one at Kore after 300 ms":
  - `typeEach("Kore")`; advance 299 ms → 0 calls; advance 1 ms → 1 call with `"Kore"`.
  - Resolve with `S(5)` → the snapshot has 5 items, `open: true`, `announcement: "5 suggestions available"`.
- "AT2: Pu sends nothing; Pun sends one":
  - `input("Pu")`, advance 1000 ms → 0 calls, `open: false`.
  - `input("Pun")`, advance 300 ms → 1 call with `"Pun"`.
- "AT3: keystrokes every 100 ms for 2 s send one request": 20 inputs (`"Kor"`, `"Kore"`, …, growing) 100 ms apart, then advance 300 ms → exactly 1 call, with the last text.
- "AT4: no request for refused text":
  - for each of `"a@b.c"`, `"www.x"`, `"http"`, `"call 9876543"`, `"Pu\u0000ne"`, `"a".repeat(61)`: input, advance 1000 ms → 0 calls, `open: false`, `announcement: ""`.
- "AT7: a late answer for older text is dropped and its request aborted":
  - `input("Kor")`, advance 300 → call A; `input("Kore")` → A's signal `aborted === true`.
  - Advance 300 → call B. Resolve B with `[P9]`, then resolve A with `[P1]`.
  - Final snapshot list placeIds `["P9"]`, and A's resolution caused no emit.
- "R4: a rejected aborted request is not a failure": A rejects with an `AbortError` after the next input; after 3 such cycles, a 4th text still sends a request.
- "keeps the old list while the next request is pending":
  - after "Kore" resolves with `S(2)`, `input("Koreg")` → the snapshot still has 2 items and `open: true`, and `placeId` is null.
- "same trimmed text doesn't refetch": after "Kore" resolves, `input("Kore ")` → advance 1000 → no new call.
- "No suggestions": resolve with `[]` → `open: false`, `list: []`, `announcement: "No suggestions"`.
- "AT16/AT17: a failure shows nothing": resolve `{ kind: "failed" }` → `open: false`, `list: []`, `announcement: ""`. Same when the fetch rejects with a `TypeError`.
- "AT18: 3 consecutive failures stop requests":
  - three different texts, each failing → after the third, a 4th input plus 1000 ms makes no call.
  - The snapshot is closed with an empty announcement.
- "R15: a success resets the failure count": fail, fail, ok, fail, fail → a 6th text still sends.
- "AT26: the 16th request is not sent": 15 different valid texts, each advanced 300 ms and resolved ok → 15 calls; a 16th text plus 300 ms → still 15 calls, snapshot closed.
- "AT10: select fills and records the placeId":
  - resolve with `[{ main: "Koregaon Park", secondary: "Pune, Maharashtra, India", placeId: "ChIJkp" }]`.
  - `select(0)` returns `"Koregaon Park, Pune, Maharashtra, India"`; the snapshot has `placeId: "ChIJkp"`, `open: false`, `list: []`.
  - Advance 1000 → no new call.
- "select out of range or while closed → null, no change".
- "AT12: an edit after select clears the placeId": after the select above, `input("Koregaon Park, Pune, Maharashtra, Indi")` → `placeId: null`.
- "setOpen": after a list of 3, `setOpen(false)` → `open: false`, list kept, `announcement: ""`; `setOpen(true)` → `open: true`, `"3 suggestions available"`; `setOpen(true)` with an empty list → stays closed.
- "R1: disabled sends nothing": `setDisabled(true)`; `input("Kore")`; advance 1000 → 0 calls. `setDisabled(true)` while a request is in flight aborts it.
- "dispose stops everything": `input("Kore")`, `dispose()`, advance 1000 → 0 calls; with a request in flight, `dispose()` then resolve → no emit.
- "AT9: no state across controllers": a second controller made after the first hit its cap still sends (state is per instance, no module-level state).

`makeSuggestFetch` (stub `f`):
- "AT9/R26: request shape":
  - `run("Kraków")` makes one call to `"/area-suggestions"` (relative, same origin);
  - `method: "GET"`, `cache: "no-store"`, `credentials: "omit"`, headers `{ "x-area-text": "Krak%C3%B3w" }`;
  - the URL contains no `?`.
- "ok reply → ok": 200 `{ suggestions: [one] }` → `{ kind: "ok", suggestions: [one] }`.
- "AT17: failures → failed":
  - 500; 404;
  - 200 with `{ suggestions: [], unavailable: true }`;
  - 200 with non-JSON;
  - 200 with an extra key `{ suggestions: [], lat: 1 }`;
  - 200 with 6 suggestions.
- "abort propagates": `f` rejects with `DOMException("…", "AbortError")` → `run` rejects.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/area-suggest-client.test.ts` passes; `npm test` green
- [ ] One commit on the feature branch: `T08: Client suggestion controller`
- [ ] This file's `Status:` is `done` (or `blocked` with the reason below)

## Out of scope
- React, the combobox markup, keyboard handling (T03/T09). The server endpoint (T06).

## Notes / blocked reason
Implemented as designed; no deviations, no files outside the list. Mutation check: removing the stale-drop guard fails the AT7 test.
