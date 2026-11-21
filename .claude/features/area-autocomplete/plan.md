# Area autocomplete: implementation plan

Spec: ./spec.md (must be `Status: approved`)
Status: draft <!-- draft → approved (user only) → building → done -->

## Base
On top of real-places (merged to `main`, PR #11). Builds on, unchanged unless a task says so:
- `parseArea`, `isContactLike`, `hasControlChars`, `AREA_MAX` (`src/lib/core/text-checks.ts`)
- `classifyArea`, `AREA_ACCEPTED_TYPES`, `AREA_PRECISE_TYPES` (`src/lib/core/place-search.ts`)
- `PLACE_ID_RE`, `AreaCandidate` (`src/lib/core/places.ts`)
- `timedFetch`, `failureForStatus`, `PlacesOptions`, `PlacesResult`, the private `parseArea` viewport parser (`src/lib/places/google.ts`), `detailsUrl` (`src/lib/places/details.ts`)
- `src/lib/places/server.ts` (the only reader of `GOOGLE_PLACES_API_KEY`)
- `handleCreateSession` (`src/lib/flows/create-session.ts`) and `createSession` (`src/app/actions.ts`)
- `CreateForm` (`src/app/create-form.tsx`), `TextInput` (`src/app/s/[code]/views/text-field.tsx`), `GoogleMapsLogo` (`src/app/s/[code]/views/google-maps-attribution.tsx`)
- `logEvent` / `LogEvent` (`src/lib/core/log-event.ts`)
- The card route `src/app/s/[code]/card/[card]/route.ts` (the pattern for a GET Route Handler that sets its own headers)

## Build preconditions
1. **T01 first** (the spec's *Verify before building*, items 1–5). Every other task depends on it. T01 may record **plan corrections** (field names, mask strings, type names, URLs, SKU and quota-method names) that later tasks apply from T01's *Notes → Plan corrections*. Anything beyond a mechanical correction makes T01 `blocked`, and building stops for the user.
2. No schema change, no migration, no `db push`, no new env var, no new npm dependency.

## Design summary
A new GET Route Handler `/area-suggestions` takes the creator's partial text from a request header (`x-area-text`, URI-encoded; never the URL, so it can't reach Vercel request logs, browser history or analytics). It checks the text with a core rule (`suggestableText`: trimmed, 3–60 chars, no control characters, not contact-like). Text that fails gets `{ suggestions: [] }` with no Google call. Text that passes goes through `handleAreaSuggest` (a DI flow) to `autocompleteAreasWithEnv` in `src/lib/places/server.ts`. That calls Places Autocomplete (New) with English, a primary-type restriction, no location bias, no session token and a 3 s timeout. The flow filters Google's predictions on our server with the same type lists `classifyArea` uses (`filterPredictions`, core). It drops any whose text would fail `parseArea`, caps the list at 5 and returns only `{ main, secondary, placeId }`. A Google failure returns `{ suggestions: [], unavailable: true }`, so the client can count failures (R15) while the list stays empty (R14). Nothing is stored, cached or logged except a fixed event name. On the landing page, `CreateForm` renders a new `AreaCombobox` (client) over the existing `TextInput`. A framework-free controller `createAreaSuggester` (`src/lib/flows/area-suggest-client.ts`, unit-tested with fake timers) owns debounce, abort, stale-response dropping, the 15-request cap, the 3-failure stop, the picked place ID and the live-region text. A pure `comboKey` reducer (core) owns keyboard behaviour. Picking a suggestion fills the field and adds a hidden `placeId` input, which any edit removes. On create, `handleCreateSession` validates the text exactly as today. Then, if `placeId` matches `PLACE_ID_RE`, it resolves the area with one Place Details call (`lookupAreaById`, mask `id,types,viewport`) and `classifyArea`; a lookup failure falls back to today's text lookup. The stored `area_text` is the field text at submit.

## Data model
No change. `sessions.area_text` (2–60 chars) and `sessions.area_place_id` already exist. A picked suggestion stores its fill text as `area_text` and the resolved ID as `area_place_id`, deleted with the session as today.

## Access control
| Resource | anonymous (creator before create, any visitor) | creator | guest | admin | enforced by |
|----------|-----------|------------|--------------|-------|-------------|
| `GET /area-suggestions` | allowed, no cookie read | same | same | n/a | Route Handler: no `cookies()`, no DB import; input checked by `suggestableText` before any Google call |
| `createSession` with `placeId` | allowed (as today) | n/a | n/a | n/a | Server Action; `placeId` is untrusted, checked with `z.string().regex(PLACE_ID_RE)`, and the area rules re-run through `classifyArea` |

No access rule is tied to a session: the endpoint knows no session and returns only area-level suggestions (R3, R6). D2: no per-IP or per-origin limit (accepted risk).

## Fixed values (one place: `src/lib/core/area-suggest.ts`)
| Constant | Value | Spec |
|----------|-------|------|
| `SUGGEST_MIN_CHARS` | 3 | R1 |
| `SUGGEST_MAX_CHARS` | 60 (= `AREA_MAX`) | R1 |
| `SUGGEST_DEBOUNCE_MS` | 300 | R1 |
| `SUGGEST_LIMIT` | 5 | R2 |
| `SUGGEST_MAX_REQUESTS` | 15 | R24 |
| `SUGGEST_MAX_FAILURES` | 3 | R15 |
| `AREA_SUGGEST_PATH` | `"/area-suggestions"` | A2 |
| `AREA_TEXT_HEADER` | `"x-area-text"` | P1 |
| `AREA_TEXT_HEADER_MAX` | 1000 (encoded header length; 60 chars × 4 UTF-8 bytes × 3 `%XX` = 720 fits) | R1 |

In `src/lib/places/autocomplete.ts` (subject to T01 corrections):
| Constant | Value |
|----------|-------|
| `AUTOCOMPLETE_URL` | `https://places.googleapis.com/v1/places:autocomplete` |
| `AUTOCOMPLETE_FIELD_MASK` | `suggestions.placePrediction.placeId,suggestions.placePrediction.types,suggestions.placePrediction.structuredFormat` |
| `AUTOCOMPLETE_PRIMARY_TYPES` | `["locality", "sublocality", "neighborhood", "postal_town", "administrative_area_level_3"]` (5, the API's maximum; no type collection mixed in) |
| `AUTOCOMPLETE_TIMEOUT_MS` | 3000 (R14) |

In `src/lib/places/area-by-id.ts`: `AREA_ID_FIELD_MASK = "id,types,viewport"`, timeout `PLACES_TIMEOUT_MS` (3000, R11/AT14).

New `LogEvent` names (fixed, R27): `area_suggest_failed`, `area_id_lookup_failed`. `places_fallback:no_key` is reused.

## Core rules (pure, `src/lib/core/`)

### `area-suggest.ts` (T02)
```ts
export type RawPrediction = { placeId: string; types: string[]; main: string | null; secondary: string | null };
export type AreaSuggestion = { main: string; secondary: string | null; placeId: string };

/** R1: the trimmed text if suggestions may be requested for it, else null. */
export function suggestableText(raw: string): string | null;
/** R8: the field text a pick fills in, or null if the suggestion can't be shown. */
export function fillTextFor(s: { main: string; secondary: string | null }): string | null;
/** R2, R3, R6, R8: Google order, filtered, de-duplicated by placeId, at most 5. */
export function filterPredictions(raw: readonly RawPrediction[]): AreaSuggestion[];
/** R18 */
export function announceCount(n: number): string;
export const SuggestReplySchema: z.ZodType<SuggestReply>; // strict
export type SuggestReply = { suggestions: AreaSuggestion[]; unavailable?: true };
```
Rules:
- `suggestableText(raw)`: `t = raw.trim()`; null if `t.length < 3` or `t.length > 60` or `hasControlChars(t)` or `isContactLike(t)`; else `t`. (Control characters are checked on the trimmed text; a leading or trailing tab or newline is trimmed away, as `parseArea` does.)
- `fillTextFor({ main, secondary })`: candidates in order: (1) if `secondary` is a non-empty string, `` `${main}, ${secondary}` `` when its length ≤ 60; (2) `main` when its length ≤ 60. Return the first candidate whose `parseArea(c)` is `{ ok: true, area: c }` (passes and is already trimmed), else null.
- `filterPredictions(raw)`: keep, in input order, each prediction where all of these hold:
  - `PLACE_ID_RE.test(placeId)`;
  - `main` is a non-empty string of at most 60 chars (AT11: a longer main text is never shown);
  - no type is in `AREA_PRECISE_TYPES`, and at least one type is in `AREA_ACCEPTED_TYPES`;
  - `fillTextFor` is non-null;
  - its `placeId` has not been seen earlier in the list.

  Then take the first 5. Output `{ main, secondary: secondary === "" ? null : secondary, placeId }` with `main` and `secondary` byte-for-byte as Google sent them (R2 "unedited").
- `announceCount(0)` = `"No suggestions"`, `announceCount(1)` = `"1 suggestion available"`, `announceCount(n)` = `` `${n} suggestions available` ``.
- `SuggestReplySchema` = `z.object({ suggestions: z.array(z.object({ main: z.string().min(1).max(60), secondary: z.string().max(300).nullable(), placeId: z.string().regex(PLACE_ID_RE) }).strict()).max(5), unavailable: z.literal(true).optional() }).strict()`.

### `combobox.ts` (T03)
```ts
export type ComboState = { open: boolean; active: number | null; count: number };
export type ComboResult = { open: boolean; active: number | null; select: number | null; preventDefault: boolean };
export function comboKey(s: ComboState, key: string): ComboResult;
```
`count` is the length of the current suggestion list (which may be closed). Rules (R17):
| key | condition | result |
|-----|-----------|--------|
| `ArrowDown` | open, count > 0 | active = `active === null ? 0 : (active + 1) % count`; preventDefault |
| `ArrowDown` | closed, count > 0 | open = true, active = 0; preventDefault |
| `ArrowUp` | open, count > 0 | active = `active === null ? count - 1 : (active - 1 + count) % count`; preventDefault |
| `Enter` | open and active !== null | select = active, open = false, active = null; preventDefault (no submit) |
| `Enter` | otherwise | unchanged, no preventDefault (native submit with the typed text) |
| `Escape` | open | open = false, active = null; preventDefault (text kept) |
| `Tab` | open | open = false, active = null; **no** preventDefault (focus moves on, nothing selected) |
| anything else, or the rows above when their condition fails | | unchanged, select null, no preventDefault |

`select` is null except on Enter with an active option.

## Server logic

### Google client: `autocompleteAreas` (T04), `src/lib/places/autocomplete.ts`
`autocompleteAreas(text: string, o: PlacesOptions): Promise<PlacesResult<RawPrediction[]>>`
- No key (`undefined` or `""`) → `{ ok: false, reason: "no_key" }`, zero fetches.
- One `POST AUTOCOMPLETE_URL` via `timedFetch` with `AUTOCOMPLETE_TIMEOUT_MS`; init: `method: "POST"`, `headers` **exactly** `{ "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": AUTOCOMPLETE_FIELD_MASK }`, `body: JSON.stringify(buildAutocompleteBody(text))`, `redirect: "error"`, `cache: "no-store"`.
- `buildAutocompleteBody(text)` = `{ input: text, languageCode: "en", includedPrimaryTypes: [...AUTOCOMPLETE_PRIMARY_TYPES] }`. Exactly these three keys: no `locationBias`, `locationRestriction`, `origin`, `regionCode`, `includedRegionCodes`, `sessionToken` or `includeQueryPredictions` (R5, D3, AT8).
- Status mapping: `failureForStatus` (429 → `quota` / `rate_limit`, 401/403 → `auth`, 5xx → `server_error`, else `http_error`); timeout → `timeout`; fetch throws → `network`; body read fails → `network`; non-JSON or non-object → `invalid_response`.
- Parse `{ suggestions?: unknown[] }` (missing → `[]`). For each entry, take `placePrediction` (skip entries without one, e.g. `queryPrediction`). Keep it if `placeId` is a string. Then `types` = its string entries (missing → `[]`), `main` = `structuredFormat.mainText.text` if a string else null, `secondary` = `structuredFormat.secondaryText.text` if a string else null. No filtering here (core does it).
- Never logs, never throws (whole body in try/catch → `invalid_response`).

### Google client: `lookupAreaById` (T05), `src/lib/places/area-by-id.ts`
`lookupAreaById(placeId: string, o: PlacesOptions): Promise<PlacesResult<AreaCandidate>>`
- No key → `no_key`, zero fetches. `!PLACE_ID_RE.test(placeId)` → `invalid_response`, zero fetches.
- One `GET detailsUrl(placeId)` (`https://places.googleapis.com/v1/places/<id>?languageCode=en`) via `timedFetch` with `PLACES_TIMEOUT_MS`; headers exactly `{ "X-Goog-Api-Key": key, "X-Goog-FieldMask": AREA_ID_FIELD_MASK }`, `redirect: "error"`, `cache: "no-store"`.
- Same status mapping. 200 body → `parseAreaCandidate(json)` (the existing private `parseArea` in `google.ts`, renamed and exported by T05; behaviour unchanged). Null (no string `id`) → `invalid_response`.
- Uses the **GetPlace** quota (Place Details), shared with card views. If it's exhausted, create falls back to the text lookup (SearchText) by R11.

### `server.ts` wrappers
- T04: `autocompleteAreasWithEnv(text: string)` → `autocompleteAreas(text, { apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: globalThis.fetch })`.
- T05: `lookupAreaByIdWithEnv(placeId: string)` → `lookupAreaById(placeId, { apiKey: …, fetch: globalThis.fetch })`.

### Suggest flow: `handleAreaSuggest` (T06), `src/lib/flows/area-suggest.ts`
```ts
export type AreaSuggestDeps = { autocomplete(text: string): Promise<PlacesResult<RawPrediction[]>>; log(e: LogEvent): void };
export async function handleAreaSuggest(deps: AreaSuggestDeps, header: string | null): Promise<SuggestReply>;
```
1. `header` null, or `header.length > AREA_TEXT_HEADER_MAX` → `{ suggestions: [] }`.
2. `decodeURIComponent(header)` in try/catch; a throw → `{ suggestions: [] }`.
3. `t = suggestableText(decoded)`; null → `{ suggestions: [] }` (no Google call, R1/R23, AT4/AT25).
4. `r = await deps.autocomplete(t)` (a throw counts as `invalid_response`).
5. `!r.ok` → `deps.log(r.reason === "no_key" ? "places_fallback:no_key" : "area_suggest_failed")`; return `{ suggestions: [], unavailable: true }`.
6. Else `{ suggestions: filterPredictions(r.value) }`.

Never throws, never logs anything but those two names, and keeps no module-level state (R7).

### Route: `GET /area-suggestions` (T06), `src/app/area-suggestions/route.ts`
- `export async function GET(req: Request): Promise<Response>`. It reads only `req.headers.get(AREA_TEXT_HEADER)`. No `cookies()`, no `params`, no DB import, and nothing from the URL.
- Calls `handleAreaSuggest({ autocomplete: autocompleteAreasWithEnv, log: logEvent }, header)`.
- Always `200` with `JSON.stringify(reply)` and headers `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Content-Type: application/json`. Any throw → the same headers with `{"suggestions":[]}`.
- Under Cache Components, reading the request makes the handler dynamic. `npm run build` must list `ƒ /area-suggestions`. If it shows as static (`○`), add `await connection()` from `next/server` at the top (read `node_modules/next/dist/docs/01-app/02-guides/migrating-to-cache-components.md` § Route Handlers first).
- Other methods: Next answers 405 by itself.

### Create with place ID (T07)
`CreateSessionDeps` gains `resolveAreaById(placeId: string): Promise<PlacesResult<AreaCandidate>>`. The input becomes `{ area: unknown; fromCode: unknown; placeId?: unknown }`.
- **"Swipe again" (`fromCode` present):** `placeId` is ignored; nothing changes.
- **Typed area:** text validation is unchanged and runs first (R12). Then:
  1. `id = z.string().regex(PLACE_ID_RE).safeParse(input.placeId)`. Not a success (absent, `""`, a non-string, a malformed or a 301+-char value) → go to step 3 (the text path).
  2. `byId = await deps.resolveAreaById(id.data)` (called once):
     - `byId.ok`: `c = classifyArea(byId.value)`.
       - `too_precise` → `log("area_too_precise")`, return `area_too_precise`.
       - `not_found` → `log("area_unresolved")`, return `area_not_found`.
       - `ok` → `area = { text: p.area, placeId: c.placeId, bounds: c.bounds, boundsAt: now }`. Skip step 3.
     - `!byId.ok`: log `area_id_lookup_failed`, unless `reason === "no_key"` (the text path then logs `places_fallback:no_key` itself). Continue to step 3.
  3. Today's text path, unchanged (`deps.resolveArea(p.area)`, `classifyArea`, the same outcomes and logs).
- `area.text` is always `p.area`, the trimmed field text (R13, AT29).
- `src/app/actions.ts`: pass `placeId: formData.get("placeId")` and `resolveAreaById: lookupAreaByIdWithEnv`. `ERROR_COPY` is unchanged (AT13's message already exists).
- Worst case: ID lookup timeout (3 s) plus text lookup (3 s) = 6 s before the session is created. That's accepted (R11, AT14), and only when Google is slow.

## Client logic

### Controller: `createAreaSuggester` (T08), `src/lib/flows/area-suggest-client.ts`
Framework-free and dependency-injected, with no `server-only` or DB imports. It is imported by the client hook.
```ts
export type SuggestFetchResult = { kind: "ok"; suggestions: AreaSuggestion[] } | { kind: "failed" };
export type SuggestFetch = (text: string, signal: AbortSignal) => Promise<SuggestFetchResult>;
export type SuggestSnapshot = { list: AreaSuggestion[]; open: boolean; announcement: string; placeId: string | null };
export type AreaSuggester = {
  input(text: string): void;          // every user edit of the field
  select(index: number): string | null; // returns the fill text, or null if nothing to select
  setOpen(open: boolean): void;       // Escape / Tab / blur (false), ArrowDown on a closed list (true)
  setDisabled(disabled: boolean): void;
  snapshot(): SuggestSnapshot;
  dispose(): void;
};
export function createAreaSuggester(deps: {
  fetchSuggestions: SuggestFetch;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  onChange(s: SuggestSnapshot): void; // called with a fresh object after every state change
}): AreaSuggester;
export function makeSuggestFetch(f: typeof fetch): SuggestFetch;
```
State: `list` (≤ 5), `open`, `announcement` (`""` initially), `placeId` (null), `shownFor` (the text whose answer is in `list`, or null), `sent` (requests sent this page load), `failures` (consecutive), `stopped`, `disabled`, `timer`, `inflight: { id, controller } | null`, `seq`.

- **`input(text)`**:
  1. `placeId = null` (R9).
  2. Clear the timer. Abort the in-flight request (an abort never counts as a failure). `seq++`.
  3. `t = suggestableText(text)`. If `t === null` or `stopped` or `disabled`: `list = []`, `open = false`, `shownFor = null`, `announcement = ""`; emit; return.
  4. If `t === shownFor`: emit (placeId changed) and return, keeping the list (no refetch for the same trimmed text).
  5. Otherwise keep the current `list` and `open` as they are (no flicker while typing; the UI resets its active option on every input) and emit. Schedule `send(t)` after `SUGGEST_DEBOUNCE_MS`.
- **`send(t)`** (timer fires):
  1. If `sent >= SUGGEST_MAX_REQUESTS`: `stopped = true`, close and clear as in input step 3; emit; return (AT26).
  2. Otherwise `sent++`, `id = seq`, create a new `AbortController`, then `await fetchSuggestions(t, signal)` inside try/catch (a rejection is `failed` unless the signal was aborted).
  3. When it settles, **drop the result** if `id !== seq` or the signal was aborted (R4, AT7). Then clear `inflight`.
  4. `ok`: `failures = 0`; `list = suggestions.slice(0, 5)`; `shownFor = t`; `open = list.length > 0`; `announcement = announceCount(list.length)`.
  5. `failed`: `failures++`; `list = []`; `open = false`; `shownFor = null`; `announcement = ""` (R18: failures say nothing). If `failures >= SUGGEST_MAX_FAILURES`, set `stopped = true` (R15, AT18). Emit.
- **`select(i)`**: if `!open` or `i` is out of range, return null. Otherwise `fill = fillTextFor(list[i])`; if null, return null. Then `placeId = list[i].placeId`; clear the timer and abort the in-flight request (`seq++`); `list = []`, `open = false`, `shownFor = fill`, `announcement = ""`; emit; return `fill`. Setting the field to `fill` doesn't call `input`, so no request is made for it.
- **`setOpen(false)`**: `open = false`, `announcement = ""`, keep `list`; emit. **`setOpen(true)`**: only if `list.length > 0`: `open = true`, `announcement = announceCount(list.length)`; emit.
- **`setDisabled(d)`**: `disabled = d`. If true: clear the timer, abort (`seq++`), `list = []`, `open = false`, `shownFor = null`, `announcement = ""`; emit.
- **`dispose()`**: clear the timer, abort, ignore later results; no emit.
- **`makeSuggestFetch(f)`** returns `(text, signal) =>` one `f(AREA_SUGGEST_PATH, { method: "GET", headers: { [AREA_TEXT_HEADER]: encodeURIComponent(text) }, signal, cache: "no-store", credentials: "omit" })`.
  - `res.status !== 200`, a JSON parse failure, `SuggestReplySchema.safeParse` failure or `unavailable === true` → `{ kind: "failed" }`.
  - Otherwise `{ kind: "ok", suggestions }`.
  - A rejection (including `AbortError`) propagates (the controller handles it). Nothing is logged.

### UI (T09)
- **`src/app/s/[code]/views/text-field.tsx`**: `TextInput` gains an optional `below?: ReactNode`. The `<input>` is wrapped in `<div className="relative w-full">…{below}</div>`. Label, help, error and `aria-describedby` are unchanged (R19). No other caller changes.
- **`src/app/use-area-suggestions.ts`** (`"use client"`): `useAreaSuggestions(disabled: boolean)`.
  - Holds a `SuggestSnapshot` in `useState`.
  - One `useEffect([])` creates the controller with `makeSuggestFetch((...a) => fetch(...a))`, `window.setTimeout` / `window.clearTimeout`, and `onChange: setSnapshot`, keeps it in a ref, and disposes it in the cleanup. Before hydration the field is plain (R16).
  - A second effect calls `setDisabled(disabled)`.
  - Returns `{ snapshot, input, select, setOpen }`, each a no-op while the ref is null.
- **`src/app/area-combobox.tsx`** (`"use client"`): `AreaCombobox(props: { id; name; label; placeholder; help; maxLength; value: string; onValueChange(v: string): void; disabled: boolean; error: string | null })`.
  - Local `active: number | null` (reset to null on every input and whenever `snapshot.list` changes).
  - Renders `TextInput` with all passed props plus `autoComplete="off"`, `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded={open}`, `aria-controls={`${id}-listbox`}` and `aria-activedescendant={open && active !== null ? `${id}-option-${active}` : undefined}`.
  - `onChange` calls `onValueChange(v)`, `input(v)` and resets `active`.
  - `onKeyDown` calls `comboKey({ open, active, count: list.length }, e.key)`: `preventDefault` if asked, apply `active`; if `open` differs, `setOpen(result.open)`; if `select !== null`, call `choose(select)`.
  - `onBlur` calls `setOpen(false)`.
  - `choose(i)`: `fill = select(i)`; if non-null, `onValueChange(fill)`, `active = null`.
  - `below` = the popup:
    ```
    <div hidden={!open} className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-md border-2 border-line-strong bg-surface-raised shadow-(--shadow-card)">
      <ul id={`${id}-listbox`} role="listbox" aria-label="Suggestions">
        {open && list.map((s, i) => <li id={`${id}-option-${i}`} role="option" aria-selected={i === active}
          onMouseDown={(e) => e.preventDefault()} onClick={() => choose(i)}
          className={"flex min-h-12 cursor-pointer flex-col justify-center border-l-4 px-4 py-2 text-left " + (i === active ? "border-ink bg-surface-sunken" : "border-transparent")}>
          <span className="text-body text-ink">{s.main}</span>
          {s.secondary && <span className="text-body-sm text-ink-muted">{s.secondary}</span>}
        </li>)}
      </ul>
      {open && <div className="border-t-2 border-line"><GoogleMapsLogo /></div>}
    </div>
    ```
    `onMouseDown` + `preventDefault` keeps focus in the input on click or tap (R17). The marker is the 4 px left bar plus the sunken background (R19). There's no transition or animation (R20). The logo shows only while the list is open with options (R21, AT23).
  - After the `TextInput`: `{snapshot.placeId && <input type="hidden" name="placeId" value={snapshot.placeId} />}` (R9) and an always-mounted `<p role="status" aria-live="polite" className="sr-only">{snapshot.announcement}</p>` (R18).
- **`src/app/create-form.tsx`**: replaces `<TextInput …>` with `<AreaCombobox …>`. It keeps the literal props `id="area" name="area" label="Where?" placeholder="e.g. Koregaon Park, Pune" help="A city or neighbourhood, not your address." maxLength={60}`, so `create-copy.test.ts` still reads them from this file (R22, AT24). It passes `value={area}`, `onValueChange={setArea}`, `disabled={pending}` and `error={state.error}`.
- States: **idle/plain** (no list), **open** (1–5 options plus logo), **no suggestions** (closed, announced), **failed/stopped** (closed, silent), **submitting** (disabled, list closed). There's no spinner and no error copy for suggestion failures (R14).

## Integrations
- **Google Places Autocomplete (New)**, `places:autocomplete`, called by our server only.
  - **Sent:** the trimmed partial text (3–60 chars, not contact-like), `languageCode: "en"`, the primary-type list; the API key in a header; the field mask.
  - **Not sent:** location bias, coordinates, region, session token, client IP or user agent. Our server makes its own fetch, so no browser header is forwarded.
  - Google may bias by the *caller's* IP when no bias is given. The caller is our Vercel function (its region, `iad1` by default), not the creator. T01 records whether this applies (P6).
  - **Billing:** per request (no session token, D3).
  - **Failure:** empty list, `unavailable: true`, `area_suggest_failed` (or `places_fallback:no_key`).
- **Google Place Details (New)**, mask `id,types,viewport`, one call per create with a valid `placeId`. On failure: the text lookup (Text Search, as today).
- No OpenAI involvement.

## Privacy enforcement
1. **No personal data:**
   - Text that is contact-like, has control characters or is outside 3–60 chars is never sent (`suggestableText`, both client and server).
   - The text travels in a header, never the URL, so it isn't in Vercel request logs, browser history, the Referer or analytics (P1).
   - Address-level results are removed on our server (`filterPredictions`, R3), and the reply carries only three fields (`SuggestReplySchema.strict()`, R6).
   - No identifiers or cookies: `credentials: "omit"`, and the route never reads cookies.
2. and 3. Not touched.
4. The endpoint is not tied to a session or code.
5. **Short retention:**
   - Nothing is stored. There's no module-level state in the flow or the route; `Cache-Control: private, no-store`; and the fetch is `cache: "no-store"` on both hops.
   - `logEvent` takes only fixed names.
   - The browser keeps only the current list, in memory.
   - A picked suggestion's text becomes `area_text` (D1, accepted risk, recorded in CLAUDE.md by T10).
6. **Server-only access:**
   - Google is called only from `src/lib/places/autocomplete.ts` and `area-by-id.ts`, through `server.ts`, the only reader of the key. The existing scan in `places-privacy.test.ts` keeps enforcing this.
   - The browser calls only `/area-suggestions`. `src/app/` holds no Google host (existing scan).
   - The logo is self-hosted (existing `GoogleMapsLogo`).
7. **Analytics:** no events added. Page-view URLs are unchanged, and the suggestion text never sits in a URL (P1). T01 item 5 confirms that Web Analytics doesn't record `fetch` URLs.

## Ops & config
- **No** new dependency, env var, scheduled job, migration or Vercel setting.
- **Google Cloud (user, before merge; AT27, A5):**
  - Places API (New) is already enabled and the key is already restricted to it. Autocomplete (New) is a method of the same API, so no new API needs enabling (T01 confirms).
  - Set a **daily quota on the Autocomplete method** (T01 records its exact name, expected `AutocompletePlaces`). The value is the user's choice (question 2).
  - Leave the existing `SearchText` / `GetPlace` / `GetPhotoMedia` quotas as they are. Picked suggestions now use `GetPlace` (shared with card views) instead of `SearchText` for the area; at one call per created session, the impact is small.
- **Deploy order:** Autocomplete quota → merge. No `db push` is needed.
- **Cost** (T01 records the list prices): about 3–5 Autocomplete requests per created session (at most 15 per page load), plus one Place Details Essentials call per picked suggestion.

## Decisions & risks
- **P1: The text goes in a header (`x-area-text`, URI-encoded), not the query string.**
  - Why: R27 forbids logging the typed text, and Vercel's request logs record the path with its query string. A header keeps it out of those logs, browser history and any Referer.
  - It keeps the endpoint a cancellable GET with no cookie (R23, A2). URI-encoding is needed because `fetch` rejects non-Latin-1 header values ("Kraków", "東京").
  - User confirms (question 1).
- **P2: A failure reply carries `unavailable: true`.** Why: R14 needs an empty list and R15 needs the client to tell a failure from a genuine "no matches". The flag carries no data.
- **P3: The previous list stays visible while the next request is pending.** It's closed only when the text becomes unsuggestable, on Escape, Tab, blur, select or disable, or on a failure. Why: no flicker on every keystroke. R4 holds because only an answer for the current text replaces the list, and the active option resets on every edit, so Enter never picks a stale option by accident. User confirms (question 3).
- **P4: Not-found or too-precise on the ID path refuses (R10); it doesn't fall back to text.** Only lookup *failures* fall back (R11).
- **P5: The server re-checks everything.** `suggestableText` on the server, `filterPredictions` after Google, and `parseArea` + `classifyArea` at create. The client checks are only there to save requests.
- **P6: Server-IP bias.** If Autocomplete (New) biases by the caller's IP when no bias is set, results lean towards the Vercel region, not the creator's location. That's compatible with R5 (nothing about the creator is used), but quality may differ outside the US (A6). Verified in T01 and in the live manual check M7. Neutralising it would need a body field that R5/AT8 forbid, so it would need a spec change.
- **P7: The controller lives in `src/lib/flows/`** as DI orchestration, like `handleSwipe`, but for the client. It is unit-tested with fake timers because the repo has no DOM test environment (no jsdom or Playwright). The combobox UI itself is verified by source tests plus manual checks.
- **P8: The type restriction is 5 explicit types, not `(regions)`.** `(regions)` brings postal codes, countries and states (all refused at create) and may omit neighbourhoods. The server filter (R3) is the real guarantee either way. T01 may correct the list.
- **Risk:** a forged `placeId` costs one Place Details call per create attempt. It's bounded by the GetPlace quota and is the same exposure class as D2 (accepted).
- **Risk:** the Activity behaviour of Next 16 can hide and re-show the landing page. The effect cleanup disposes the controller, and a new one (fresh counts) is created when the page is shown again. Accepted: "per page load" becomes "per visible mount", still bounded by the daily quota.

## Acceptance test mapping
| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T08, T02, T09 | unit + manual | `area-suggest-client.test.ts` "AT1: one request at Kore after 300 ms, none at Ko"; `area-suggest.test.ts` limit 5; manual M1 |
| AT2 | T08 | unit | `area-suggest-client.test.ts` "AT2: Pu sends nothing; Pun sends one" |
| AT3 | T08 | unit | "AT3: keystrokes every 100 ms for 2 s send one request" |
| AT4 | T02, T06, T08 | unit | `area-suggest.test.ts` `suggestableText` cases; `area-suggest.test.ts` (flows) "AT4/AT25: refused text, no Google call"; client "AT4: no request for refused text" |
| AT5 | T02, T04, T09 | unit + manual | `filterPredictions` mixed list; `autocomplete.test.ts` parse; manual M7 ("221B Baker Street", "560001") |
| AT6 | T02, T06 | unit | `filterPredictions` 9 → 5 and the exact keys; flow reply keys |
| AT7 | T08 | unit | "AT7: late Kor answer dropped, Kor aborted" |
| AT8 | T04 | unit | `autocomplete.test.ts` "AT8: body has exactly input, languageCode, includedPrimaryTypes; headers exact" |
| AT9 | T06, T08, T09 | unit + source + manual | flow console-spy tests; route source scan (`private, no-store`, no cookies/db/console); client "no state across controllers"; manual M2 (network panel) |
| AT10 | T07, T08, T09 | unit + manual | `create-session.test.ts` "AT10: picked ID resolves once, no text lookup"; client select test; manual M3 |
| AT11 | T02 | unit | `fillTextFor` 70-char and 61-char-main cases |
| AT12 | T08, T09 | unit + manual | client "AT12: an edit after select clears placeId"; manual M3 step 5 |
| AT13 | T07 | unit | "AT13: restaurant ID refused"; "AT13: malformed ID ignored, text path" |
| AT14 | T07 | unit | "AT14: ID timeout → text area"; "AT14: both fail → curated" |
| AT15 | T07 | unit | existing `create-session.test.ts` AT1/AT2 cases plus "AT15: 2 chars, no placeId, text path" |
| AT16 | T04, T06, T08 | unit + manual | `autocomplete.test.ts` no-key; flow "AT16: no_key → unavailable, logs places_fallback:no_key"; client "failure shows nothing"; manual M4 |
| AT17 | T04, T06, T08 | unit | client status mapping per code; flow "AT17: each failure → unavailable"; client failed → closed, silent |
| AT18 | T08 | unit | "AT18: 3 consecutive failures stop requests" |
| AT19 | T09 | source + manual | `create-copy.test.ts` (name="area" still in form, placeId only conditional); manual M5 |
| AT20 | T03, T09 | unit + manual | `combobox.test.ts` table; manual M6 |
| AT21 | T02, T09 | unit + source + manual | `announceCount`; `area-combobox.test.ts` ARIA attributes; manual M6 (VoiceOver/TalkBack) |
| AT22 | T09 | source + manual | `design-system-scan.test.ts`, `design-tokens.test.ts`, `client-handlers.test.ts` green; `area-combobox.test.ts` `min-h-12`, marker classes, no `animate-`/`transition`; manual M8 |
| AT23 | T09 | source + manual | `area-combobox.test.ts` logo rendered under `open &&`; manual M1, M4 |
| AT24 | T09 | source | existing `create-copy.test.ts` help-text assertion |
| AT25 | T06 | unit + source | flow tests; route source scan: no `cookies` |
| AT26 | T08 | unit | "AT26: the 16th request is not sent" |
| AT27 | T06, T10 | unit + manual | flow 429 → unavailable; manual M9 (quota set in Google Cloud; create still works) |
| AT28 | T06, T10 | source + manual | existing `places-privacy.test.ts` key/hosts scans; manual M10 (bundle grep, network log) |
| AT29 | T07 | unit | "AT29: area.text is the trimmed field text"; deletion is covered by the existing cascade (real-places pgTAP) |

Manual checks M1–M10 are written out in T09 (M1–M8) and T10 (M9, M10, M7 live). They all go in the PR.

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Verify Google facts and terms | opus | none | A | todo |
| T02 | Core suggestion rules and log names | sonnet | T01 | B | todo |
| T03 | Core combobox keyboard reducer | sonnet | T01 | B | todo |
| T04 | Google Autocomplete client | sonnet | T02 | C | todo |
| T05 | Google area-by-ID client | sonnet | T04 | D | todo |
| T06 | Suggestions endpoint | sonnet | T04 | D | todo |
| T07 | Create from a picked place ID | sonnet | T05 | E | todo |
| T08 | Client suggestion controller | sonnet | T02 | C | todo |
| T09 | Area combobox on the create form | sonnet | T03, T06, T07, T08 | F | todo |
| T10 | CLAUDE.md, ops and final manual checks | sonnet | T09 | G | todo |

Parallel groups (only in separate worktrees or cloud sessions; one at a time per checkout):
- B: T02 ∥ T03.
- C: T04 ∥ T08 (and T03 if it's still running).
- D: T05 ∥ T06 (T05 edits `google.ts` and `server.ts`; T06 edits neither).
- T07 needs T05.

Shared files: `server.ts` (T04 then T05, sequential), `log-event.ts` (T02 only), `create-session.ts` / `actions.ts` (T07 only), `text-field.tsx` / `create-form.tsx` (T09 only).

## Questions for the user
1. **Where the typed text travels** (P1): (a) a request header, so it never appears in Vercel request logs, browser history or URLs (recommended); (b) the query string `?q=` as the spec's privacy note assumed, accepting that Vercel's request logs show it for their retention period (CLAUDE.md would then record that exception).
2. **Autocomplete daily quota** (A5): (a) 1,000 per day (recommended, about 200–300 sessions' typing); (b) 500 per day for the first test period; (c) a higher number once real usage is known.
3. **List while typing** (P3): (a) keep the last list visible until the new answer arrives (recommended, no flicker); (b) close the list on every keystroke and reopen it when the answer comes.
