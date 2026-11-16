# T14: Photo endpoint and referrer policy

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02 (`pool_cards`), T07 (`fetchPhotoWithEnv`, `places_photo_failed`)
Parallel group: D (with T05, T09, T11; disjoint files)
Covers: AT8 (photo part), AT33, AT34, AT35 (server part), AT44 (photo after expiry), AT47; R26, R27, R28 (referrer header), R35

## Goal
A Route Handler at `/s/[code]/photo/[card]?size=card|row` serves a pool card's photo only to a participant of a live session whose pool is built. It fetches the bytes from Google server-side and returns them with `private, no-store`. Everyone else gets 404 with no Google call. Session routes send `Referrer-Policy: no-referrer`.

## Context to read first
- `CLAUDE.md` (cookie path `/s/<code>`: why the route lives under the session path; `server-only`; Next 16 gotchas)
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` (Route Handlers, `RouteContext`, dynamic behaviour with `cacheComponents`), and `…/04-functions/cookies.md`
- `.claude/features/real-places/spec.md`: R26–R28, R35, A5, A9, AT33–AT35
- `.claude/features/real-places/plan.md` → *Pure core* (`photo-access.ts`), *Data layer* (`db/photo.ts`, `photo-gate.ts`), *Actions and routes → Photo route*, `next.config.ts`
- `.claude/features/real-places/tasks/T01-verify-google-terms.md` → *Hand-off → Photo Cache-Control verdict* (keep `private, no-store` regardless; record the verdict in *Notes*)
- `src/lib/db/sessions.ts` (`getParticipantsAndCaller`: token-hash comparison stays in the db module), `src/lib/participant.ts` (`readCallerTokenHash`), `src/lib/places/server.ts`, `next.config.ts`, `src/app/places-privacy.test.ts`

## Design (copied from plan.md)
**`src/lib/core/photo-access.ts`**
```ts
export type PhotoSize = "card" | "row";
export const PHOTO_WIDTH: Record<PhotoSize, number> = { card: 800, row: 200 };
export function parsePhotoSize(v: string | null): PhotoSize | null; // "card" | "row" only
export type PhotoGate = { now: Date; expiresAt: Date; poolStatus: string | null; isParticipant: boolean; card: { photoName: string | null } | null };
export function canServePhoto(g: PhotoGate): boolean;
// g.now < g.expiresAt && g.poolStatus === "built" && g.isParticipant && g.card !== null && g.card.photoName !== null
```
**`src/lib/db/photo.ts`** (`server-only`; every function throws only fixed errors):
- `getPhotoSession(code): Promise<{ id: string; expiresAt: Date; poolStatus: string | null } | null>`.
- `isSessionParticipant(sessionId, tokenHash: string | null): Promise<boolean>`: false for a null hash; otherwise `select id from participants where session_id = $1 and token_hash = $2 limit 1`. The hash is never returned.
- `getPoolPhotoName(sessionId, cardId): Promise<{ photoName: string | null } | null>`: `select photo_name from pool_cards where session_id = $1 and id = $2`.

**`src/lib/photo-gate.ts`** (`server-only`):
```ts
export async function loadPhotoGate(code: string, cardId: string): Promise<(PhotoGate & { photoName: string | null }) | null>;
// session = getPhotoSession(code) → null → null
// tokenHash = readCallerTokenHash(session.id); isParticipant = isSessionParticipant(session.id, tokenHash)
// card = isParticipant ? getPoolPhotoName(session.id, cardId) : null   (no pool read for visitors)
```
**`src/app/s/[code]/photo/[card]/route.ts`**: `export async function GET(request: Request, ctx: RouteContext<"/s/[code]/photo/[card]">)`:
1. `{ code, card } = await ctx.params`; `size = parsePhotoSize(new URL(request.url).searchParams.get("size"))`.
2. `!isValidCode(code)`, `card` not a uuid (`z.uuid().safeParse`), or `size === null` → 404.
3. `gate = await loadPhotoGate(code, card)`; `!gate || !canServePhoto({ ...gate, now: new Date() })` → 404. **No Google call** on any path so far.
4. `r = await fetchPhotoWithEnv(gate.photoName!, PHOTO_WIDTH[size])`: ok → 200 with `r.body` and `Content-Type: r.contentType`; not ok → `logEvent("places_photo_failed")`, 502.
5. Any thrown error (db) → 404, with no logging of the error (catch without reading it).
6. **Every** response has `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`. The 404/502 bodies are empty.
7. Export only `GET`. Don't add `'use cache'` or any caching segment config.

**`next.config.ts`**: in `headers()`, add `{ key: "Referrer-Policy", value: "no-referrer" }` to the existing `/s/:code` entry, and add a second entry `source: "/s/:code/:path*"` with the same `Cache-Control` and `Referrer-Policy` headers.

**`src/app/places-privacy.test.ts`** (add):
- "AT34: the route gates before Google": in `route.ts`, `canServePhoto(` appears before `fetchPhotoWithEnv(` in the source text, and the file doesn't import `src/lib/places/google` directly.
- "AT34: no caching": `route.ts` contains `private, no-store` and doesn't contain `use cache`, `revalidate` or `s-maxage`.
- "R28: referrer policy": `next.config.ts` contains `Referrer-Policy` and `no-referrer`, and the `/s/:code/:path*` source.
- "AT33: the photo name never reaches a component": `photo_name` appears under `src/` only in `src/lib/db/photo.ts`, `src/lib/db/pool.ts` (select-as-boolean or the RPC mapping), `src/lib/flows/build-pool.ts` (row mapping) and `src/lib/database.types.ts`; never under `src/app/`.

## Files
- Create: `src/lib/core/photo-access.ts`, `src/lib/core/photo-access.test.ts`
- Create: `src/lib/db/photo.ts`, `src/lib/photo-gate.ts`, `src/app/s/[code]/photo/[card]/route.ts`
- Modify: `next.config.ts`, `src/app/places-privacy.test.ts`

## Steps
1. Read the Next docs above. Write the tests; see them fail.
2. Implement.
3. **Manual** (local Supabase + `npm run dev`, with a real `GOOGLE_PLACES_API_KEY` in `.env.local` only if the user provides one; otherwise steps a–c only):
   - (a) Insert a built session with 8 `pool_cards` (one with `photo_name 'places/x/photos/y'`) and set the creator cookie → `curl -i --cookie "p_<id>=<token>" "http://localhost:3000/s/<code>/photo/<cardId>?size=card"` → with no key: 502, `Cache-Control: private, no-store`, and the log line `[preferences] places_photo_failed`.
   - (b) The same URL without the cookie → 404, and no `places_photo_failed` log.
   - (c) `?size=big` → 404; a card id from another session → 404; `pool_status 'pending'` → 404; `expires_at` in the past → 404.
   - (d) With a real key and a real photo name, (a) → 200 with an image, ≤ 800 px wide; `?size=row` → ≤ 200 px.
   - (e) `curl -I http://localhost:3000/s/<code>` → `Referrer-Policy: no-referrer`.
4. `npm test`, `npm run check`, `npm run build`.

## Tests
`src/lib/core/photo-access.test.ts`:
- "parsePhotoSize": `"card"` and `"row"` → themselves; `null`, `""`, `"CARD"` and `"big"` → null.
- "AT34: participant, built, in pool, photo" → true.
- "AT34/AT8: visitor" (`isParticipant: false`) → false; "other session's card" (`card: null`) → false; "before the pool is built" (`pending`, `fallback`, null) → false; "AT44: expired" (`now >= expiresAt`) → false; "no photo" (`photoName: null`) → false.
- "PHOTO_WIDTH": card 800, row 200.

`src/app/places-privacy.test.ts`: the four cases under *Design*.

**Manual** (PR, M5): steps 3 (a)–(e) with the expected results above.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes, and the build output lists `/s/[code]/photo/[card]` as a dynamic route
- [ ] Manual checks 3 (a)–(c) and (e) give the stated results (record them in *Notes*; (d) only with a user-provided key)
- [ ] One commit on the feature branch: `T14: photo endpoint and referrer policy`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The `<img>` components and `onError` tiles (T17, T18).
- Any shared or browser caching of photos (R27: `private, no-store` until the user decides otherwise).

## Notes / blocked reason
