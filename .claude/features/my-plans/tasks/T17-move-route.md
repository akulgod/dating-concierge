# T17: Move redemption route

Feature: my-plans
Status: done <!-- todo → in-progress → done | blocked -->
Model: opus
Depends on: T14, T03
Covers: AT7 (same browser), AT8, AT19 (forged/absent cookie), AT20, AT24 (route part), AT27, AT36, AT50

Why opus: this is the only code that replaces a seat's secret. The order of the cookie reads, the database call and the cookie writes decides whether a failure can strand a seat, and Route Handler cookie behaviour under Cache Components (Set-Cookie on a 303, path-scoped cookies, the move cookie always cleared) needs care beyond the spec below.

## Goal
`GET /s/<code>/open` redeems the move code from its httpOnly cookie, replaces the seat's token through `redeem_seat_move`, sets the new participant cookie only after the database said `moved`, always clears the move cookie, and redirects to the session link (with `?seat=own` when this browser already holds another seat).

## Context to read first
- `CLAUDE.md` (participant cookie `p_<sessionId>` with path `/s/<code>`; "Cookies can only be set in Server Actions or Route Handlers"; Route Handlers under Cache Components set `private, no-store` themselves; `redirect()` outside try/catch)
- `src/lib/participant.ts`, `src/lib/core/token.ts`, `src/lib/core/code.ts` (`isValidCode`)
- `src/app/s/[code]/card/[card]/route.ts` (a session Route Handler), `src/app/account/google/callback/route.ts` (303 with cookies)
- `src/lib/core/plan-handoff.ts` (`moveCookieName`, `ownSeatPath`), T14's `redeem_seat_move`
- `next.config.ts` (`/s/:code/:path*` headers)

## Design (copied from plan.md)
`src/lib/flows/seat-move.ts`:
```ts
export type RedeemMoveDeps = {
  getSession(code: string): Promise<{ id: string; code: string; expiresAt: Date } | null>;
  moveToken(sessionId: string): Promise<string | null>;      // well-formed or null
  callerHash(sessionId: string): Promise<string | null>;     // hash of p_<sessionId>, or null
  clearMoveCookie(session: { id: string; code: string }): Promise<void>;
  newToken(): { token: string; hash: string };
  hash(token: string): string;
  redeem(sessionId: string, moveHash: string, callerHash: string | null, newHash: string):
    Promise<"moved" | "same" | "own_seat" | "invalid">;
  setParticipant(session: { id: string; code: string }, token: string, maxAgeSeconds: number): Promise<void>;
  now(): Date;
  log(e: LogEvent): void;
};
export async function handleRedeemMove(deps: RedeemMoveDeps, code: unknown): Promise<{ to: string }>;
```
1. `code` invalid (`isValidCode`) → `{ to: "/" }`.
2. `session = getSession(code)`; null → `{ to: `/s/${code}` }`.
3. `await clearMoveCookie(session)` (always, before anything else can fail; wrap so its failure doesn't stop the rest).
4. `token = await moveToken(session.id)`; null → `/s/<code>`. `now() >= expiresAt` → `/s/<code>`.
5. `{ token: fresh, hash: freshHash } = newToken()`; `r = await redeem(session.id, hash(token), await callerHash(session.id), freshHash)` in `try`; throw → `log("my_plans_move_failed")`, `/s/<code>` (the database either moved nothing, or committed; see step 6 note).
6. `moved` → `await setParticipant(session, fresh, Math.max(1, Math.ceil((expiresAt − now) / 1000)))` → `/s/<code>`. (The cookie is written only after the database committed, so a failed DB call never leaves this browser with an unknown token. If the response were lost after commit the seat would be on no browser until the holder taps Open here again; that's the accepted recovery.)
7. `own_seat` → `{ to: ownSeatPath(code) }`. `same` / `invalid` → `/s/<code>`.
Nothing is ever logged except the one fixed name; no token, hash, code or id.

`src/lib/participant.ts`:
- `setParticipantCookie(session, token, maxAgeSeconds = MAX_AGE_SECONDS)` (new optional parameter; existing callers unchanged).
- `readMoveToken(sessionId): Promise<string | null>`: `cookies().get(moveCookieName(sessionId))?.value`, returned only when `isWellFormedToken`.
- `clearMoveCookie(session)`: `cookies().set(moveCookieName(session.id), "", { httpOnly: true, sameSite: "lax", secure: NODE_ENV === "production", path: `/s/${session.code}`, maxAge: 0 })`.

`src/lib/db/seat-move.ts` (`server-only`): `redeemSeatMove(sessionId, codeHash, callerHash, newHash)` via rpc `redeem_seat_move`; anything but the four strings or an error → `throw new Error("seat_move")`.

`src/app/s/[code]/open/route.ts`:
```ts
export async function GET(request: NextRequest, ctx: RouteContext<"/s/[code]/open">): Promise<Response> {
  let to = "/";
  try {
    const { code } = await ctx.params;
    to = (await handleRedeemMove({ getSession: getSessionByCode-mapped, moveToken: readMoveToken,
      callerHash: readCallerTokenHash, clearMoveCookie, newToken: newParticipantToken-mapped,
      hash: hashToken, redeem: redeemSeatMove, setParticipant: setParticipantCookie,
      now: () => new Date(), log: logEvent }, code)).to;
  } catch { /* fall through to the redirect */ }
  return NextResponse.redirect(new URL(to, request.url), { status: 303, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
```
`getSession` maps `getSessionByCode` to `{ id, code, expiresAt }`; `newToken` maps `newParticipantToken()` (`{ token, tokenHash }`) to `{ token, hash }`. The route reads no query parameter. It never imports account code.

## Files
- Create: `src/app/s/[code]/open/route.ts`, `src/lib/flows/seat-move.ts`, `src/lib/flows/seat-move.test.ts`, `src/lib/db/seat-move.ts`
- Modify: `src/lib/participant.ts`

## Steps
1. Write `seat-move.test.ts`; see it fail.
2. Implement; `npx vitest run src/lib/flows/seat-move.test.ts src/app/accounts-separation.test.ts`; `npm run check`; `npm run build`.
3. Check by hand that a 303 from this route carries both Set-Cookie headers (cleared `mv_…`, new `p_…`) with `Path=/s/<code>` and `HttpOnly`: insert a move code with psql (`plan_handoffs` row, `created_at = now()`), set `mv_<sessionId>` in the browser, open `/s/<code>/open`, inspect the response in devtools. Record the result in the PR.

## Tests
`src/lib/flows/seat-move.test.ts` (fake deps record call order; plain names):
- "a valid code moves the seat here": `redeem` → `moved` → `setParticipant(session, fresh, n)` called once after `redeem`, with `n` = seconds to expiry rounded up; `{ to: "/s/C0de123456" }`; `clearMoveCookie` called first.
- "the cookie is written only after the database moved the seat": `redeem` throws → `setParticipant` not called, `log("my_plans_move_failed")` once, `{ to: "/s/…" }`.
- "this browser already holds that seat": `same` → no `setParticipant`, `/s/<code>`.
- "this browser has its own seat": `own_seat` → no `setParticipant`, `{ to: "/s/C0de123456?seat=own" }`.
- "expired, used or forged codes move nothing": `invalid` → no `setParticipant`, `/s/<code>`.
- "no move cookie: nothing moves and nothing is asked": `moveToken` null → `redeem` not called, `setParticipant` not called, `clearMoveCookie` still called.
- "an ended session moves nothing": `now() >= expiresAt` → `redeem` not called.
- "unknown link": `getSession` null → `/s/<code>`, nothing else called; invalid code `"../x"` → `{ to: "/" }`, `getSession` not called.
- "the move hash, never the token, reaches the database": `redeem` receives `hash(token)`, the caller hash and the fresh hash; no call argument to `log` other than the fixed name.
- "a failed clear doesn't stop the move": `clearMoveCookie` throws → the rest still runs.

Source checks (same file):
- `open/route.ts` exports only `GET`, contains `status: 303`, `"private, no-store"`, `"no-referrer"`, no `searchParams`, no `@/lib/auth`, no `account`.
- `participant.ts`: `clearMoveCookie` uses `path: \`/s/${session.code}\`` and `maxAge: 0`; `readMoveToken` uses `isWellFormedToken`.

Manual (for the PR): step 3 above; M13, M14, M15 after T18.

## Done when
- [x] `npm run check` passes
- [x] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [x] One commit on the feature branch: `T17: Move redemption route`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Creating move codes and the Open UI (T18). The moved screen (T16).

## Notes / blocked reason
- Built as designed. Files: `src/app/s/[code]/open/route.ts`, `src/lib/flows/seat-move.ts` (+ test), `src/lib/db/seat-move.ts`, `src/lib/participant.ts` (`setParticipantCookie` optional `maxAgeSeconds`, `readMoveToken`, `clearMoveCookie`). No files outside the list.
- `redeemSeatMove` casts `callerHash as string` for the rpc because the generated types mark every argument non-null; the SQL accepts null (same pattern as `src/lib/db/picks.ts`).
- Extra test: a session ending in under a second still gets a 1-second cookie (the `Math.max(1, …)` floor).
- Next merges `cookies()` writes from a Route Handler into the returned `NextResponse.redirect` (`appendMutableCookies` in the app-route module), so both Set-Cookie headers ride on the 303.
- Checked against `next start`: the route answers 303 with no-store. `next.config.ts`'s `/s/:code/:path*` header rule overrides the route's own headers, so the response carries `Referrer-Policy: same-origin` (not `no-referrer`) and the config's longer no-store Cache-Control, the same as the card and photo routes. The redirect target is our own session link, so nothing leaves the site either way. If `no-referrer` is wanted on the wire, that's a `next.config.ts` change for the re-plan.
- Manual step 3 (both Set-Cookie headers with `Path=/s/<code>` and `HttpOnly` on a real move) not run: only Postgres was up in this VM (no REST API), and starting the full stack would stop the shared DB and overwrite `.env.local`. Left for the PR's manual checks, with M13 to M15 after T18.
- If `setParticipant` itself threw after `moved`, the route redirects to `/` and the seat is on no browser until Open here is tapped again (the accepted recovery).

