import "server-only";
import { cookies } from "next/headers";
import { generateToken, hashToken, isWellFormedToken } from "@/lib/core/token";

// Participant identity: a random token in an httpOnly cookie p_<sessionId>.
// The database only ever sees hashToken(token).

const MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // matches session expiry (R16)

export const participantCookieName = (sessionId: string) => `p_${sessionId}`;

/** Hash of the caller's token for this session, or null if they have none. */
export async function readCallerTokenHash(sessionId: string): Promise<string | null> {
  const token = (await cookies()).get(participantCookieName(sessionId))?.value;
  return token && isWellFormedToken(token) ? hashToken(token) : null;
}

/** New token + hash. Store the hash first; call setParticipantCookie only once that succeeded. */
export function newParticipantToken(): { token: string; tokenHash: string } {
  const token = generateToken();
  return { token, tokenHash: hashToken(token) };
}

/**
 * Server Functions only: cookies can't be set while a Server Component renders.
 * Scoped to path /s/<code>, so the browser sends it only to its own session link
 * (and the Server Actions posted there), not to every page on the site.
 */
export async function setParticipantCookie(
  session: { id: string; code: string },
  token: string,
): Promise<void> {
  (await cookies()).set(participantCookieName(session.id), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: `/s/${session.code}`,
    maxAge: MAX_AGE_SECONDS,
  });
}
