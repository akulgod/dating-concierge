# T06: Suggestions endpoint

Feature: area-autocomplete
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04 (and T02)
Parallel group: D (with T05)
Covers: AT4 (server), AT6, AT9 (server), AT16, AT17, AT25, AT27 (code part), AT28 (code part)

## Goal
`GET /area-suggestions` returns up to 5 area suggestions for the text in the `x-area-text` header. It's orchestrated by a DI flow `handleAreaSuggest` that's unit-tested with fakes.

## Context to read first
- `CLAUDE.md`: *Route Handlers under Cache Components*; `logEvent` fixed names; principles 1, 5, 6, 7; "Never `console.error(err)`"
- `src/app/s/[code]/card/[card]/route.ts` (headers pattern, try/catch)
- `src/lib/flows/create-session.ts` and its test (DI flow + console-spy afterEach pattern)
- `src/lib/core/area-suggest.ts` (T02), `src/lib/places/server.ts` (`autocompleteAreasWithEnv`, T04)
- `src/app/places-privacy.test.ts` (source-scan pattern)
- `node_modules/next/dist/docs/01-app/02-guides/migrating-to-cache-components.md` § "Route Handlers (`GET`)"

## Design (copied from plan.md)
File `src/lib/flows/area-suggest.ts` (no `server-only`, no DB):
```ts
export type AreaSuggestDeps = { autocomplete(text: string): Promise<PlacesResult<RawPrediction[]>>; log(e: LogEvent): void };
export async function handleAreaSuggest(deps: AreaSuggestDeps, header: string | null): Promise<SuggestReply>;
```
1. `header` null, or `header.length > AREA_TEXT_HEADER_MAX` (1000) → `{ suggestions: [] }`.
2. `decodeURIComponent(header)` in try/catch; a throw → `{ suggestions: [] }`.
3. `t = suggestableText(decoded)`; null → `{ suggestions: [] }`. No Google call.
4. `r = await deps.autocomplete(t)`. A throw is treated as `{ ok: false, reason: "invalid_response" }`.
5. `!r.ok` → `deps.log(r.reason === "no_key" ? "places_fallback:no_key" : "area_suggest_failed")`; return `{ suggestions: [], unavailable: true }`.
6. Else `{ suggestions: filterPredictions(r.value) }`.

It never throws, never logs anything else, and has no module-level state (no cache, no counters).

File `src/app/area-suggestions/route.ts`:
- `export async function GET(req: Request): Promise<Response>`. It reads only `req.headers.get(AREA_TEXT_HEADER)`. No `cookies()`, no `params`, no `@/lib/db` import, nothing read from the URL, no `console.`.
- `reply = await handleAreaSuggest({ autocomplete: autocompleteAreasWithEnv, log: logEvent }, header)`.
- Always status 200 with body `JSON.stringify(reply)` and headers:
  `{ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Type": "application/json" }`.
  Any throw → the same headers with `{"suggestions":[]}`.
- Under Cache Components, reading the request makes the handler dynamic. `npm run build` must list `ƒ /area-suggestions`. If it's static (`○`), add `await connection()` from `next/server` at the top.

## Files
- Create: `src/lib/flows/area-suggest.ts`, `src/lib/flows/area-suggest.test.ts`, `src/app/area-suggestions/route.ts`, `src/app/area-suggest-route.test.ts`

## Steps
1. Write the tests; see them fail.
2. Implement the flow, then the route.
3. `npm run check`, `npm test`, `npm run build` (check the route table line for `/area-suggestions`).

## Tests
File `src/lib/flows/area-suggest.test.ts`. Use console spies in `beforeEach`. `afterEach` asserts every console line matches `/^\[preferences\] [a-z_:]+$/` and none contains `Kore`, `ChIJ`, `Pune` or `Error`. Use a fake `autocomplete` (`vi.fn`) and `log: vi.fn(logEvent)`. `enc = encodeURIComponent`.
- "AT25: valid text → filtered suggestions":
  - header `enc("Kore")`; autocomplete returns 2 neighbourhoods plus 1 restaurant (as `RawPrediction`s).
  - Reply equals `{ suggestions: [the 2 neighbourhoods as { main, secondary, placeId }] }`, with no `unavailable` key.
  - autocomplete is called once with `"Kore"`, and nothing is logged.
- "trims before sending": `enc("  Kore ")` → autocomplete called with `"Kore"`.
- "non-Latin text round-trips": `enc("Kraków")` and `enc("東京都")` → called with the decoded text.
- "AT4/AT25: refused text → empty, no Google call": for each of `enc("Ko")`, `enc("a@b.com")`, `enc("www.pune")`, `enc("http x")`, `enc("call 9876543")`, `enc("Pu\u0000ne")`, `enc("a".repeat(61))`:
  - reply is `{ suggestions: [] }` (no `unavailable`);
  - autocomplete is not called, and nothing is logged.
- "missing, oversized or malformed header → empty, no call": `null`, `"x".repeat(1001)`, `"%E0%A4%A"` (bad escape).
- "AT6: at most 5, three keys each": 9 valid predictions → 5 suggestions; each object's keys sorted === `["main", "placeId", "secondary"]`.
- "AT16: no key → unavailable": autocomplete returns `{ ok: false, reason: "no_key" }` → `{ suggestions: [], unavailable: true }`; log called once with `"places_fallback:no_key"`.
- "AT17/AT27: each failure → unavailable": for `quota`, `rate_limit`, `auth`, `server_error`, `http_error`, `timeout`, `network`, `invalid_response` → `{ suggestions: [], unavailable: true }`; log called once with `"area_suggest_failed"`.
- "a throwing autocomplete → unavailable, area_suggest_failed, no rejection".
- "AT9: no caching across requests": two calls with the same header → autocomplete called twice.
- "AT9: Google returns only precise types → empty, not unavailable": `{ suggestions: [] }`, nothing logged.

File `src/app/area-suggest-route.test.ts` (source scan of `./area-suggestions/route.ts`, read with `readFileSync`):
- "AT9: private, no-store": the source contains `"private, no-store"`, `"nosniff"` and `"no-referrer"`.
- "AT25: no cookie or session": the source doesn't contain `cookies`, `@/lib/db`, `loadSessionView` or `params`.
- "AT9/R27: no logging of its own": no `console.`; the source contains `logEvent` only as the injected logger.
- "R26: uses the server-only wrapper": the source contains `autocompleteAreasWithEnv` and `handleAreaSuggest`; it doesn't contain `googleapis`, `GOOGLE_PLACES_API_KEY` or `searchParams`.
- "only GET": the source exports `GET` and no `POST`/`PUT`/`DELETE`/`PATCH`.

Existing `src/app/places-privacy.test.ts` must stay green (AT28: key only in `server.ts`, no Google hosts in `src/app`).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/area-suggest.test.ts src/app/area-suggest-route.test.ts src/app/places-privacy.test.ts` passes; `npm test` green
- [ ] `npm run build` passes and lists `ƒ /area-suggestions` (note the line in *Notes*)
- [ ] One commit on the feature branch: `T06: Suggestions endpoint`
- [ ] This file's `Status:` is `done` (or `blocked` with the reason below)

## Out of scope
- The client fetch and controller (T08), the UI (T09), CLAUDE.md (T10), `next.config.ts` (the route sets its own headers).

## Notes / blocked reason
- Build route table line: `├ ƒ /area-suggestions` (dynamic; no `connection()` needed).
- `PlacesFailure` is imported from `@/lib/core/log-event` so the flow avoids importing `@/lib/places/google` (keeps it DB/server-free); the result type is the structurally identical `PlacesResult`.
- Route test asserts `logEvent` appears exactly twice (import + `log: logEvent`).
