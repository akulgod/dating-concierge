import "server-only";
import { isValidCode } from "@/lib/core/code";
import { resolveView, type View } from "@/lib/core/view";
import {
  countSwipes,
  getParticipantByTokenHash,
  getParticipants,
  getSessionByCode,
  type ParticipantRow,
  type SessionRow,
} from "@/lib/db/sessions";
import { readCallerTokenHash } from "@/lib/participant";

export type SessionView =
  | { view: "not_found"; session: null; caller: null }
  | { view: Exclude<View, "not_found">; session: SessionRow; caller: ParticipantRow | null; callerSwipeCount: number };

/**
 * Load what resolveView needs for this link and the caller's cookie, and return
 * its verdict. Shared by the /s/[code] page and Server Actions so both enforce
 * the same rules. Reads cookies, so call it only at request time.
 */
export async function loadSessionView(code: string): Promise<SessionView> {
  const notFound = { view: "not_found", session: null, caller: null } as const;
  if (!isValidCode(code)) return notFound;

  const session = await getSessionByCode(code);
  if (!session) return notFound;

  const tokenHash = await readCallerTokenHash(session.id);
  const [participants, caller] = await Promise.all([
    getParticipants(session.id),
    tokenHash ? getParticipantByTokenHash(session.id, tokenHash) : Promise.resolve(null),
  ]);
  const callerSwipeCount = caller ? await countSwipes(caller.id) : 0;

  const view = resolveView({
    session,
    participants,
    caller,
    callerSwipeCount,
    deckLength: session.deck.length,
    now: new Date(),
  });
  if (view === "not_found") return notFound;
  return { view, session, caller, callerSwipeCount };
}
