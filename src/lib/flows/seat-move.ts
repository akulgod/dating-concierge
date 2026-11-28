import { isValidCode } from "@/lib/core/code";
import type { LogEvent } from "@/lib/core/log-event";
import { ownSeatPath } from "@/lib/core/plan-handoff";

// Redeems a move code from its cookie: the seat's token is replaced in the database
// first, and this browser gets the new participant cookie only once that committed,
// so a failed database call never leaves the browser holding a token the database
// doesn't know. If writing the cookie fails after the move committed, the seat is on
// no browser until the holder taps Open here again from My Plans, which still holds it.

export type MoveSession = { id: string; code: string; expiresAt: Date };

export type RedeemMoveDeps = {
  getSession(code: string): Promise<MoveSession | null>;
  /** The move code from this browser's cookie, only when well formed. */
  moveToken(sessionId: string): Promise<string | null>;
  /** Hash of this browser's participant cookie for the session, or null. */
  callerHash(sessionId: string): Promise<string | null>;
  clearMoveCookie(session: { id: string; code: string }): Promise<void>;
  newToken(): { token: string; hash: string };
  hash(token: string): string;
  redeem(
    sessionId: string,
    moveHash: string,
    callerHash: string | null,
    newHash: string,
  ): Promise<"moved" | "same" | "own_seat" | "invalid">;
  setParticipant(session: { id: string; code: string }, token: string, maxAgeSeconds: number): Promise<void>;
  now(): Date;
  log(e: LogEvent): void;
};

export async function handleRedeemMove(deps: RedeemMoveDeps, code: unknown): Promise<{ to: string }> {
  if (typeof code !== "string" || !isValidCode(code)) return { to: "/" };
  const session = await deps.getSession(code);
  const link = { to: `/s/${code}` };
  if (!session) return link;

  // Read both cookies before clearing: in a Route Handler a read after the clear sees the
  // cleared value.
  const token = await deps.moveToken(session.id);
  const callerHash = token ? await deps.callerHash(session.id) : null;

  // The move code is single-use whatever happens next, so its cookie goes before anything else.
  try {
    await deps.clearMoveCookie(session);
  } catch {
    // the cookie expires within a minute anyway
  }

  if (!token) return link;
  if (deps.now().getTime() >= session.expiresAt.getTime()) return link;

  const fresh = deps.newToken();
  let result: Awaited<ReturnType<RedeemMoveDeps["redeem"]>>;
  try {
    result = await deps.redeem(session.id, deps.hash(token), callerHash, fresh.hash);
  } catch {
    deps.log("my_plans_move_failed");
    return link;
  }

  if (result === "moved") {
    const left = Math.ceil((session.expiresAt.getTime() - deps.now().getTime()) / 1000);
    try {
      await deps.setParticipant(session, fresh.token, Math.max(1, left));
    } catch {
      deps.log("my_plans_move_failed");
    }
    return link;
  }
  if (result === "own_seat") return { to: ownSeatPath(code) };
  return link;
}
