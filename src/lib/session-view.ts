import "server-only";
import { isValidCode } from "@/lib/core/code";
import { logEvent } from "@/lib/core/log-event";
import type { GroupKind } from "@/lib/core/group";
import type { ChipSet } from "@/lib/core/places";
import { isPoolStuck, visibleArea } from "@/lib/core/pool-state";
import {
  deriveSessionState,
  needsLikes,
  type Progress,
  type SessionStateInput,
} from "@/lib/core/session-state";
import type { View } from "@/lib/core/view";
import { getPickDecks, getPickSubmittedAt } from "@/lib/db/picks";
import { getPoolCardIds, savePoolFallback } from "@/lib/db/pool";
import { getLikedIds } from "@/lib/db/results";
import {
  getParticipantsAndCaller,
  getSessionByCode,
  getSwipedActivityIds,
  isMovedToken,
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
      /** Results only: the caller finished last. */
      finishedLast: boolean;
      /** Results only: the overlap (matches, near-misses); null on other views. */
      results: { matches: string[]; nearMisses: string[] } | null;
      chipSet: ChipSet;
      /** The area text, only while the pool is pending or built. */
      area: string | null;
      /** The shared deck is a built place pool: card ids are pool_cards ids. */
      pool: boolean;
      /** Number of people in the session. */
      groupSize: number;
      /** Group-only counts (never who); null for pairs and outside swipe/waiting views. */
      progress: Progress | null;
      /** Every seat is taken. */
      full: boolean;
      /** solo, pair or group, by the session's size. */
      kind: GroupKind;
      /** Pairs only: the other participant's id (live match); null otherwise. Server-side only. */
      otherId: string | null;
    };

/**
 * Load what deriveSessionState needs for this link and the caller's cookie, and
 * return its verdict. Shared by the /s/[code] page and Server Actions so both
 * enforce the same rules. Reads cookies, so call it only at request time.
 * Everyone's likes are read only once everyone has finished round 1 (needsLikes).
 */
export async function loadSessionView(
  code: string,
  { skipShare }: { skipShare: boolean },
): Promise<SessionView> {
  const notFound = { view: "not_found", session: null, caller: null } as const;
  if (!isValidCode(code)) return notFound;

  const loaded = await getSessionByCode(code);
  if (!loaded) return notFound;
  let session = loaded;

  const tokenHash = await readCallerTokenHash(session.id);
  const { participants, caller } = await getParticipantsAndCaller(
    session.id,
    tokenHash,
  );
  const ids = participants.map((p) => p.id);
  const now = new Date();

  // Stuck pool: a participant's load falls back to curated cards; visitors never trigger it.
  let poolStatus = session.poolStatus;
  if (poolStatus === "pending" && caller && now < session.expiresAt) {
    const times = await getPickSubmittedAt(ids);
    if (isPoolStuck(times, session.groupSize, now)) {
      if (await savePoolFallback(session.id)) logEvent("places_fallback:stuck");
      // Re-read: a build may have won the race.
      poolStatus = (await getSessionByCode(code))?.poolStatus ?? poolStatus;
    }
  }
  session = { ...session, poolStatus };

  // A built pool is the shared deck (its ids are pool_cards ids).
  const sharedDeck =
    session.deck ??
    (poolStatus === "built" ? await getPoolCardIds(session.id) : null);

  // Picks only matter for per-person decks; skip the query for shared-deck sessions.
  let pickDecks =
    sharedDeck === null
      ? await getPickDecks(ids)
      : new Map<string, string[] | null>();

  // Repair: the caller's picks are in but their deck was never built (e.g. a failed build).
  if (
    sharedDeck === null &&
    caller &&
    now < session.expiresAt &&
    pickDecks.has(caller.id) &&
    pickDecks.get(caller.id) === null
  ) {
    await ensureParticipantDeck(caller.id);
    pickDecks = await getPickDecks(ids);
  }

  // Only a browser with no current seat can be a moved one; expired links stay expired.
  const callerMoved =
    caller === null && tokenHash !== null && now < session.expiresAt
      ? await isMovedToken(session.id, tokenHash)
      : false;

  const swipedIds = caller ? await getSwipedActivityIds(caller.id) : [];
  const base: Omit<SessionStateInput, "likes"> = {
    session: {
      expiresAt: session.expiresAt,
      groupSize: session.groupSize,
      sharedDeck,
      poolPending: poolStatus === "pending",
    },
    participants,
    callerId: caller?.id ?? null,
    pickDecks,
    callerSwipedIds: swipedIds,
    now,
    skipShare,
    callerMoved,
  };
  const likes = needsLikes(base)
    ? await getLikedIds(participants.map((p) => p.id))
    : null;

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
    finishedLast: state.finishedLast,
    results: state.results,
    chipSet: session.chipSet,
    area: visibleArea(session.areaText, poolStatus),
    pool: poolStatus === "built",
    groupSize: session.groupSize,
    progress: state.progress,
    full: state.full,
    kind: state.kind,
    otherId: state.otherId,
  };
}
