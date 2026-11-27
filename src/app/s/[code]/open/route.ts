import { NextResponse, type NextRequest } from "next/server";
import { logEvent } from "@/lib/core/log-event";
import { hashToken } from "@/lib/core/token";
import { getSessionByCode } from "@/lib/db/sessions";
import { redeemSeatMove } from "@/lib/db/seat-move";
import { handleRedeemMove } from "@/lib/flows/seat-move";
import {
  clearMoveCookie,
  newParticipantToken,
  readCallerTokenHash,
  readMoveToken,
  setParticipantCookie,
} from "@/lib/participant";

// Moves a seat to this browser. The move code arrives only in its httpOnly cookie,
// never in the URL; the response is always a redirect to the session link.

const HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } as const;

export async function GET(request: NextRequest, ctx: RouteContext<"/s/[code]/open">): Promise<Response> {
  let to = "/";
  try {
    const { code } = await ctx.params;
    to = (
      await handleRedeemMove(
        {
          getSession: async (c) => {
            const s = await getSessionByCode(c);
            return s ? { id: s.id, code: s.code, expiresAt: s.expiresAt } : null;
          },
          moveToken: readMoveToken,
          callerHash: readCallerTokenHash,
          clearMoveCookie,
          newToken: () => {
            const { token, tokenHash } = newParticipantToken();
            return { token, hash: tokenHash };
          },
          hash: hashToken,
          redeem: redeemSeatMove,
          setParticipant: setParticipantCookie,
          now: () => new Date(),
          log: logEvent,
        },
        code,
      )
    ).to;
  } catch {
    // fall through to the redirect
  }
  return NextResponse.redirect(new URL(to, request.url), { status: 303, headers: HEADERS });
}
