import "server-only";
import { isValidCode } from "@/lib/core/code";
import { resolveView, type View } from "@/lib/core/view";
import {
  getParticipantsAndCaller,
  getSessionByCode,
  getSwipedActivityIds,
  type ParticipantRow,
  type SessionRow,
} from "@/lib/db/sessions";
import { getSubmittedParticipantIds } from "@/lib/db/picks";
import { readCallerTokenHash } from "@/lib/participant";

export type SessionView =
  | { view: "not_found"; session: null; caller: null }
  | {
      view: Exclude<View, "not_found">;
      session: SessionRow;
      caller: ParticipantRow | null;
      /** Deck ids the caller hasn't swiped yet, in deck order (whole deck for visitors). Only the caller's own swipes are read. */
      remaining: string[];
      /** Activity ids the caller has swiped. Server-side only. */
      swipedIds: string[];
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
  const submitted = await getSubmittedParticipantIds(participants.map((p) => p.id));
  const swipedIds = caller ? await getSwipedActivityIds(caller.id) : [];
  const deckIds = new Set(session.deck);
  const callerSwipeCount = swipedIds.filter((id) => deckIds.has(id)).length;

  const view = resolveView({
    session,
    participants,
    caller,
    callerSwipeCount,
    now: new Date(),
    skipShare,
    deckBuilt: session.deck !== null,
    callerSubmittedPicks: caller ? submitted.has(caller.id) : false,
  });
  if (view === "not_found") return notFound;
  const swiped = new Set(swipedIds);
  const remaining = session.deck.filter((id) => !swiped.has(id));
  return { view, session, caller, remaining, swipedIds, callerSwipeCount, participants };
}
