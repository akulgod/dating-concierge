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
import { ensureSessionDeck } from "@/lib/ensure-session-deck";
import { readCallerTokenHash } from "@/lib/participant";

export type SessionView =
  | { view: "not_found"; session: null; caller: null }
  | {
      view: Exclude<View, "not_found">;
      session: SessionRow;
      caller: ParticipantRow | null;
      /** Deck ids the caller hasn't swiped yet, in deck order (whole deck for visitors). Only the caller's own swipes are read. */
      remaining: string[];
      /** The session's deck, or [] while it isn't built (views other than swipe, waiting and results). */
      deck: string[];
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

  let session = await getSessionByCode(code);
  if (!session) return notFound;

  const tokenHash = await readCallerTokenHash(session.id);
  const { participants, caller } = await getParticipantsAndCaller(session.id, tokenHash);
  // Picks only matter until the deck exists; skip the query for built-deck sessions (every swipe and poll).
  const submitted =
    session.deck === null ? await getSubmittedParticipantIds(participants.map((p) => p.id)) : new Set<string>();

  // Repair (R14): both picks are in but the deck was never built (e.g. a failed build).
  if (
    session.deck === null &&
    new Date() < session.expiresAt &&
    participants.length === 2 &&
    submitted.size === 2
  ) {
    await ensureSessionDeck(session.id);
    session = await getSessionByCode(code);
    if (!session) return notFound;
  }

  const deck = session.deck ?? [];
  const swipedIds = caller ? await getSwipedActivityIds(caller.id) : [];
  const deckIds = new Set(deck);
  const callerSwipeCount = swipedIds.filter((id) => deckIds.has(id)).length;

  const view = resolveView({
    session,
    participants,
    caller,
    callerSwipeCount,
    now: new Date(),
    skipShare,
    // Interim (async-swipe T04): reproduces the shared-deck behaviour until T07 switches to deriveSessionState.
    sharedDeck: session.deck !== null,
    callerDeckBuilt: session.deck !== null,
    round1Match: participants.length === 2 && participants.every((p) => p.finishedAt !== null) ? false : null,
    callerRound2Empty: true,
    otherRound2Empty: true,
    callerSubmittedPicks: caller ? submitted.has(caller.id) : false,
  });
  if (view === "not_found") return notFound;
  const swiped = new Set(swipedIds);
  const remaining = deck.filter((id) => !swiped.has(id));
  return { view, session, caller, remaining, deck, swipedIds, callerSwipeCount, participants };
}
