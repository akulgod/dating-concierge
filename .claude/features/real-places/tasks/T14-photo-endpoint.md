# T14: Photo tokens, photo and avatar endpoint, referrer policy

Feature: real-places
Status: done <!-- todo → in-progress → done | blocked -->
Model: opus <!-- security-sensitive: an authenticated-encryption token format, a gate that must make no Google call on any rejection path, and SSRF limits on the avatar fetch and the photo `photoUri` hop (T07b); mistakes here leak data or open a proxy -->
Depends on: T02 (`pool_cards`), T05 (`isAvatarUrl` in `place-view.ts`), T07b (`fetchPhotoMediaWithEnv`, `fetchAvatarWithEnv`)
Parallel group: E (with T10, T15; disjoint files)
Covers: AT8 (photo part), AT33 (no Google refs in URLs), AT34, AT35 (server part), AT44 (photo after expiry), AT47; R26, R27, R28 (referrer header), R33, R35

## Goal
Photo names can't be stored and the endpoint may not call Place Details (R27), so the page hands each photo name or avatar URL to the endpoint inside a **sealed token** (AES-256-GCM) bound to the session, card and size. A Route Handler at `/s/[code]/photo/[card]?t=<token>` opens the token, checks that the caller is a participant of a live session whose pool is built, that the card is in that pool and that the ref belongs to that place (or is an avatar on Google's image host), then streams the bytes from Google with `private, no-store`. Everyone else gets 404 with no Google call. Session routes send `Referrer-Policy: no-referrer`.

## Context to read first
- `CLAUDE.md` (cookie path `/s/<code>`: why the route lives under the session path; `server-only`; Next 16 gotchas)
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` (Route Handlers, `RouteContext`, dynamic behaviour with `cacheComponents`), and `…/04-functions/cookies.md`
- Node `crypto` docs for `createCipheriv("aes-256-gcm")` / `getAuthTag` / `setAuthTag`
- `.claude/features/real-places/spec.md`: R26–R28, R33, R35, A5, A9, AT33–AT35
- `.claude/features/real-places/plan.md` → *Integrations' pure parts* (photo token), *Pure core* (`photo-access.ts`), *Data layer* (`db/photo.ts`, `photo-gate.ts`), *Actions and routes → Photo route*, `next.config.ts`, *Decisions* P15, P20
- `.claude/features/real-places/tasks/T01b-verify-details-avatars-logo.md` → *Notes → Plan corrections* (already applied below: photo name ≤ 1000, token `ref` ≤ 1100)
- `src/lib/db/sessions.ts` (`getParticipantsAndCaller`: token-hash comparison stays in the db module), `src/lib/participant.ts` (`readCallerTokenHash`), `src/lib/places/server.ts`, `src/lib/places/details.ts` (T07b), `src/lib/core/places.ts` (T03 patterns, `PhotoSize`, `PHOTO_WIDTH`), `next.config.ts`

## Design (copied from plan.md)
**`src/lib/places/photo-token.ts`** (no `server-only`; key injected):
```ts
export type PhotoTokenPayload = { sessionId: string; cardId: string; size: PhotoSize; ref: string };
export const PHOTO_TOKEN_MAX = 2048;
export function photoTokenKey(apiKey: string): Buffer;
// createHash("sha256").update("real-places photo token v1\0" + apiKey).digest()
export function sealPhotoToken(key: Buffer, p: PhotoTokenPayload): string;
// iv = randomBytes(12); plaintext = JSON.stringify({ s: sessionId, c: cardId, z: size, r: ref });
// AES-256-GCM; token = base64url(iv ‖ ciphertext ‖ 16-byte tag)
export function openPhotoToken(key: Buffer, token: string): PhotoTokenPayload | null;
// length ≤ PHOTO_TOKEN_MAX and /^[A-Za-z0-9_-]+$/ else null; decoded ≥ 12 + 16 + 1 bytes else null;
// decrypt + verify tag; JSON.parse; Zod strictObject { s: uuid, c: uuid, z: "card"|"row"|"avatar", r: string 1..1100 };   // photo name ≤ 1000 or avatar URL ≤ 500 (T01b)
// any failure → null. Never throws, never logs.
```
**`src/lib/places/server.ts`** (add): `sealPhotoRefWithEnv(p: PhotoTokenPayload): string | null` and `openPhotoRefWithEnv(token: string): PhotoTokenPayload | null`, both null when `GOOGLE_PLACES_API_KEY` is unset (derive the key with `photoTokenKey` per call, or memoise per key value).

**`src/lib/core/photo-access.ts`**
```ts
export type PhotoGate = { now: Date; expiresAt: Date; poolStatus: string | null; isParticipant: boolean;
  sessionId: string; cardId: string; card: { placeId: string } | null; token: PhotoTokenPayload | null };
export function canServePhoto(g: PhotoGate): boolean;
// g.now < g.expiresAt && g.poolStatus === "built" && g.isParticipant && g.card !== null && g.token !== null
// && g.token.sessionId === g.sessionId && g.token.cardId === g.cardId
// && (g.token.size === "avatar"
//      ? isAvatarUrl(g.token.ref)                                      // https and AVATAR_HOST_RE (place-view.ts, T05)
//      : g.token.ref.length <= 1000 && PHOTO_NAME_RE.test(g.token.ref) && g.token.ref.startsWith(`places/${g.card.placeId}/photos/`))
```
(`PhotoTokenPayload` is a type-only import from `src/lib/places/photo-token.ts`, which has no runtime imports into core.)

**`src/lib/db/photo.ts`** (`server-only`; fixed errors only):
- `getPhotoSession(code): Promise<{ id: string; expiresAt: Date; poolStatus: string | null } | null>`.
- `isSessionParticipant(sessionId, tokenHash: string | null): Promise<boolean>`: false for a null hash; otherwise `select id from participants where session_id = $1 and token_hash = $2 limit 1`. The hash is never returned.
- `getPoolCardPlace(sessionId, cardId): Promise<{ placeId: string } | null>`: `select place_id from pool_cards where session_id = $1 and id = $2`.

**`src/lib/photo-gate.ts`** (`server-only`):
```ts
export async function loadPhotoGate(code: string, cardId: string, token: PhotoTokenPayload | null): Promise<Omit<PhotoGate, "now"> | null>;
// session = getPhotoSession(code) → null → null
// isParticipant = isSessionParticipant(session.id, await readCallerTokenHash(session.id))
// card = isParticipant && token ? getPoolCardPlace(session.id, cardId) : null   (no pool read for visitors)
```
**`src/app/s/[code]/photo/[card]/route.ts`**: `export async function GET(request: Request, ctx: RouteContext<"/s/[code]/photo/[card]">)`:
1. `{ code, card } = await ctx.params`; `t = new URL(request.url).searchParams.get("t")`.
2. `!isValidCode(code)`, `card` not a uuid (`z.uuid().safeParse`) or `!t` → 404.
3. `token = openPhotoRefWithEnv(t)`; `gate = await loadPhotoGate(code, card, token)`; `!gate || !canServePhoto({ ...gate, now: new Date() })` → 404. **No Google call on any path so far.**
4. `r = token.size === "avatar" ? await fetchAvatarWithEnv(token.ref, PHOTO_WIDTH.avatar) : await fetchPhotoMediaWithEnv(token.ref, PHOTO_WIDTH[token.size])`: ok → 200 with `r.body` and `Content-Type: r.contentType`; not ok → `logEvent("places_photo_failed")`, 502.
5. Any thrown error → 404, the error unread and unlogged.
6. **Every** response: `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`. 404/502 bodies are empty.
7. Export only `GET`. No `'use cache'`, no caching segment config.

**`next.config.ts`**: in `headers()`, add `{ key: "Referrer-Policy", value: "no-referrer" }` to the existing `/s/:code` entry, and add a second entry `source: "/s/:code/:path*"` with the same `Cache-Control` and `Referrer-Policy` headers.

**`src/app/places-photo-privacy.test.ts`** (new):
- "AT34: the route gates before Google": in `route.ts`, `canServePhoto(` appears before both `fetchPhotoMediaWithEnv(` and `fetchAvatarWithEnv(`; the file doesn't import `src/lib/places/details` or `google` directly, and contains no `getPlaceDetails`.
- "AT34: no caching": `route.ts` contains `private, no-store` and none of `use cache`, `revalidate`, `s-maxage`.
- "R28: referrer policy": `next.config.ts` contains `Referrer-Policy`, `no-referrer` and the `/s/:code/:path*` source.
- "AT33: photo names never stored": the `supabase/migrations/*_real_places.sql` migration and every non-test file under `src/` contain no `photo_name`, and `photo-token.ts`'s sealed output is the only way a photo name leaves the server (no file under `src/app/` builds a `/photo/` URL other than through `photoSrc(`).
- "R33: no logging of refs": `route.ts`, `photo-gate.ts`, `db/photo.ts` and `photo-token.ts` contain no `console.`; the only `logEvent(` in `route.ts` is `logEvent("places_photo_failed")`.

## Files
- Create: `src/lib/places/photo-token.ts`, `src/lib/places/photo-token.test.ts`
- Create: `src/lib/core/photo-access.ts`, `src/lib/core/photo-access.test.ts`
- Create: `src/lib/db/photo.ts`, `src/lib/photo-gate.ts`, `src/app/s/[code]/photo/[card]/route.ts`, `src/app/places-photo-privacy.test.ts`
- Modify: `next.config.ts`, `src/lib/places/server.ts`

(More than five files, but each is small and they form one gate; splitting would leave a route with no gate or a gate with no route.)

## Steps
1. Read the Next and Node docs above. Write the tests; see them fail.
2. Implement the token, the pure gate, the db reads, the loader, the route, the server wrapper functions and the config.
3. **Manual** (local Supabase + `npm run dev`; with a real `GOOGLE_PLACES_API_KEY` in `.env.local` only if the user provides one):
   - (a) With no key: a built session (8 `pool_cards`), creator cookie; any `/s/<code>/photo/<cardId>?t=abc` → 404 (no key → no token opens), `Cache-Control: private, no-store`, no log line.
   - (b) Real tokens only exist once T14b's loader puts them in pages, so the 200 path (card ≤ 800 px, row ≤ 200 px, avatar ≤ 64 px) and an expired photo name (502 + `[preferences] places_photo_failed`) are checked in M5 after T17. Not here.
   - (c) With the creator cookie: `?t=` of random base64url text → 404; no `t` → 404; a non-uuid card → 404; an invalid code → 404. No `places_photo_failed` in any of these.
   - (e) `curl -I http://localhost:3000/s/<code>` → `Referrer-Policy: no-referrer`.
4. `npm test`, `npm run check`, `npm run build`.

## Tests
`src/lib/places/photo-token.test.ts`. `K = photoTokenKey("k1")`, `K2 = photoTokenKey("k2")`, `P = { sessionId: <uuid1>, cardId: <uuid2>, size: "card", ref: "places/ChIJabc/photos/ph1" }`.
- "AT34: round trip": `openPhotoToken(K, sealPhotoToken(K, P))` deep-equals `P`; also for `size: "avatar"` with `ref: "https://lh3.googleusercontent.com/a-/x=s64"`.
- "tokens differ each time" (random IV) but both open.
- "AT34: tampering fails": flipping any one character, truncating by one, appending `"A"`, and opening with `K2` → null each.
- "AT33/R26: the token hides the ref": the token string contains neither `places/`, `ChIJabc`, `googleusercontent` nor the uuids, and matches `/^[A-Za-z0-9_-]+$/`; length ≤ `PHOTO_TOKEN_MAX` for a 1100-char ref (and that token opens).
- "rejects bad input": `""`, `"%%%"`, a 2049-char string, a valid token of a payload with `z: "big"`, an extra key, or a 1101-char `r` (seal the raw JSON with a test-only helper using the same cipher) → null; never throws (wrap each in `expect(() => …).not.toThrow()`).

`src/lib/core/photo-access.test.ts`. `base` = a gate that should pass (`poolStatus "built"`, participant, `card { placeId: "ChIJabc" }`, token for the same session/card with `ref "places/ChIJabc/photos/ph1"`).
- "AT34: participant, built, own card, own photo" → true; `size: "row"` → true; avatar `"https://lh3.googleusercontent.com/a-/x=s64"` → true.
- "AT34/AT8: visitor" (`isParticipant: false`) → false.
- "AT34: other session's card" (`card: null`) → false; "token for another session" / "another card" → false.
- "AT34: before the pool is built" (`pending`, `fallback`, null) → false.
- "AT44: expired" (`now >= expiresAt`) → false.
- "AT34: a photo of a place not in the pool" (`ref "places/ChIJother/photos/ph1"`) → false; `ref "places/ChIJabc/photos/ph1/../../x"` → false; a pattern-valid 1001-char photo ref for `ChIJabc` → false, the same at 1000 chars → true.
- "AT34: any other image": avatar refs `"https://evil.com/a.png"`, `"http://lh3.googleusercontent.com/a"`, `"https://lh3.googleusercontent.com.evil.com/a"`; a card-size ref that is an avatar URL; an avatar-size ref that is a photo name → false each.
- "no token" (`token: null`) → false.

`src/app/places-photo-privacy.test.ts`: the five cases under *Design*.

**Manual** (PR, M5/M7): steps 3 (a)–(e).

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes, and the build output lists `/s/[code]/photo/[card]` as a dynamic route
- [ ] Manual checks 3 (a), (c) and (e) give the stated results (record them in *Notes*)
- [ ] One commit on the feature branch: `T14: photo tokens, photo and avatar endpoint, referrer policy`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Making tokens for real pages (T14b's loader) and the `<img>` components (T16b, T17, T18).
- Any shared or browser caching of photos (`private, no-store` until the user decides otherwise).

## Notes / blocked reason
Built as designed; only the listed files touched.

- **Gate.** Follows this task's design: `loadPhotoGate` (own narrow reads in `db/photo.ts` plus `readCallerTokenHash`), not `loadSessionView`. `loadSessionView` may write (it builds a missing deck), which a GET image endpoint shouldn't trigger, and the plan names `loadPhotoGate`. The route also checks `!token` explicitly before `canServePhoto`, so TypeScript narrows `token`. `canServePhoto` rejects a null token as well.
- **Headers.** The `next.config.ts` `/s/:code/:path*` entry wins over the route's own `Cache-Control` on the wire. Observed: `private, no-cache, no-store, max-age=0, must-revalidate` (still private + no-store). `Referrer-Policy: no-referrer` and `nosniff` are on every route response.
- **Test helper.** `photo-token.ts` exports only the designed API. The "rejects bad input" test seals raw JSON with its own copy of the cipher layout, and a sanity assertion shows that copy produces tokens that open.
- **Privacy scan.** The AT33 "no `/photo/` URL in `src/app`" scan excludes `route.ts` itself, which names its path only in the `RouteContext<"/s/[code]/photo/[card]">` type.
- **Mutation check.** Removing the session/card binding line from `canServePhoto` fails "AT34: token for another session or another card".
- **Manual checks**, against `next start` on the production build and local Supabase. The fixture was a built places session, 8 `pool_cards` and a creator cookie, deleted afterwards.
  - (a) No key, `?t=abc` → 404, empty body, `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`. No log line.
  - (c) With the creator cookie, each of these → the same empty 404, with no `places_photo_failed`: random base64url `t`, no `t`, a non-uuid card, an invalid code.
  - (e) `curl -I /s/<code>` → `Referrer-Policy: no-referrer`.
  - Extra, with a fake local key and validly sealed tokens, each → 404, server log empty:
    - a visitor (no cookie) with a good token;
    - a token for card 2 used on card 1's URL;
    - a photo ref of another pool place;
    - an `https://evil.com` avatar;
    - a token for another session;
    - the same good token after setting the session expired.

    The pass path (200 / 502) wasn't exercised, to avoid a real Google call. It stays in M5 after T14b/T17.
- **Follow-up for T14b.** Use `sealPhotoRefWithEnv` (null without a key → `photo: null`) and `photoSrc(code, card.id, token)`.

