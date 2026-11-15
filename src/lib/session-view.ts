import "server-only";
import { isValidCode } from "@/lib/core/code";
import { deriveSessionState, needsLikes, type SessionStateInput } from "@/lib/core/session-state";
import type { View } from "@/lib/core/view";
import { getPickDecks } from "@/lib/db/picks";
import { getLikedIds } from "@/lib/db/results";
import {
  getParticipantsAndCaller,
  getSessionByCode,
  getSwipedActivityIds,
  type ParticipantRow,
  type SessionRow,
} from "@/lib/db/sessions";
import { ensureParticipantDeck } from "@/lib/ensure-participant-deck";
import { readCallerTokenHash } from "@/lib/participant";

export type SessionView =
  | { view: "not_found"; session: null; caller: null }
  | {
      view: Exclude<View, "not_found">;
      session: SessionRow;
      caller: ParticipantRow | null;
      /** 1 while the caller hasn't finished round 1, else 2. */
      round: 1 | 2;
      /** The caller's whole current-round card list; [] unless view is swipe. */
      cards: string[];
      /** cards the caller hasn't swiped, in order. */
      remaining: string[];
      /** The caller's swiped ids. Server-side only. */
      swipedIds: string[];
      /** Both participants. Server-side only: never pass to a client component. */
      participants: ParticipantRow[];
      /** Both decks. Server-side only: never pass to a client component. */
      decks: { creator: string[] | null; guest: string[] | null };
      /** Results only: the caller finished last (R17). */
      finishedLast: boolean;
      /** Results only: the overlap (matches, near-misses); null on other views. */
      results: { matches: string[]; nearMisses: string[] } | null;
    };

/**
 * Load what deriveSessionState needs for this link and the caller's cookie, and
 * return its verdict. Shared by the /s/[code] page and Server Actions so both
 * enforce the same rules. Reads cookies, so call it only at request time.
 * Both people's likes are read only once both have finished round 1 (needsLikes).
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
  const ids = participants.map((p) => p.id);
  // Picks only matter for per-person decks; skip the query for shared-deck sessions.
  let pickDecks = session.deck === null ? await getPickDecks(ids) : new Map<string, string[] | null>();

  // Repair (R4, R22): the caller's picks are in but their deck was never built (e.g. a failed build).
  if (
    session.deck === null &&
    caller &&
    new Date() < session.expiresAt &&
    pickDecks.has(caller.id) &&
    pickDecks.get(caller.id) === null
  ) {
    await ensureParticipantDeck(caller.id);
    pickDecks = await getPickDecks(ids);
  }

  const swipedIds = caller ? await getSwipedActivityIds(caller.id) : [];
  const base: Omit<SessionStateInput, "likes"> = {
    session: { expiresAt: session.expiresAt, sharedDeck: session.deck },
    participants,
    callerId: caller?.id ?? null,
    pickDecks,
    callerSwipedIds: swipedIds,
    now: new Date(),
    skipShare,
  };
  const creator = participants.find((p) => p.role === "creator");
  const guest = participants.find((p) => p.role === "guest");
  const likes =
    creator && guest && needsLikes(base) ? await getLikedIds([creator.id, guest.id]) : null;

  const state = deriveSessionState({ ...base, likes });
  if (state.view === "not_found") return notFound;
  return {
    view: state.view,
    session,
    caller,
    round: state.round,
    cards: state.cards,
    remaining: state.remaining,
    swipedIds,
    participants,
    decks: state.decks,
    finishedLast: state.finishedLast,
    results: state.results,
  };
}
