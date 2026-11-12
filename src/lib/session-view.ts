import "server-only";
import { isValidCode } from "@/lib/core/code";
import { nextCardIndex } from "@/lib/core/deck";
import { resolveView, type View } from "@/lib/core/view";
import {
  getParticipantsAndCaller,
  getSessionByCode,
  getSwipedActivityIds,
  type ParticipantRow,
  type SessionRow,
} from "@/lib/db/sessions";
import { readCallerTokenHash } from "@/lib/participant";

export type SessionView =
  | { view: "not_found"; session: null; caller: null }
  | {
      view: Exclude<View, "not_found">;
      session: SessionRow;
      caller: ParticipantRow | null;
      /** Caller's next card (deck.length when all are swiped); 0 for visitors. Only the caller's own swipes are read. */
      cardIndex: number;
      callerSwipeCount: number;
      /** Both participants. Server-side only: never pass to a client component. */
      participants: ParticipantRow[];
    };

/**
 * Load what resolveView needs for this link and the caller's cookie, and return
 * its verdict. Shared by the /s/[code] page and Server Actions so both enforce
 * the same rules. Reads cookies, so call it only at request time.
 */
export async function loadSessionView(
  code: string,
  { skipShare }: { skipShare: boolean },
): Promise<SessionView> {
  const notFound = { view: "not_found", session: null, caller: null } as const;
  if (!isValidCode(code)) return notFound;

  const session = await getSessionByCode(code);
  if (!session) return notFound;

  const tokenHash = await readCallerTokenHash(session.id);
  const { participants, caller } = await getParticipantsAndCaller(session.id, tokenHash);
  const swipedIds = caller ? await getSwipedActivityIds(caller.id) : [];
  const deckIds = new Set(session.deck);
  const callerSwipeCount = swipedIds.filter((id) => deckIds.has(id)).length;

  const view = resolveView({ session, participants, caller, callerSwipeCount, now: new Date(), skipShare });
  if (view === "not_found") return notFound;
  return { view, session, caller, cardIndex: nextCardIndex(session.deck, swipedIds), callerSwipeCount, participants };
}
