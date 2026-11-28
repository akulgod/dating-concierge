import "server-only";
import type { SeatStatus } from "@/lib/core/plan-handoff";
import { logEvent } from "@/lib/core/log-event";
import { getLikedIds } from "@/lib/db/results";
import { getPickDecks, getPickSubmittedAt } from "@/lib/db/picks";
import { recordPlanMatches, snapshotPending } from "@/lib/db/plan-snapshot";
import { getPoolCardIds, getPoolCards } from "@/lib/db/pool";
import { getParticipantsAndCaller, getSeatSessionId, getSessionById, getSwipedActivityIds } from "@/lib/db/sessions";
import { getActivitiesInCatalogueOrder } from "@/lib/db/swipes";
import { finalMatches, seatStatus, type SnapshotDeps } from "@/lib/flows/plan-seat";

const deps: SnapshotDeps & { getSeatSessionId: typeof getSeatSessionId } = {
  getSeatSessionId,
  getSessionById,
  getParticipants: async (sid) => (await getParticipantsAndCaller(sid, null)).participants,
  getPickSubmittedAt,
  getPoolCardIds,
  getPickDecks,
  getSwipedIds: getSwipedActivityIds,
  getLikedIds,
  getPoolCards,
  getCatalogueOrder: getActivitiesInCatalogueOrder,
  snapshotPending,
  record: recordPlanMatches,
};

/** A saved seat's status right now. Throws on database errors; the caller handles. */
export function loadSeatStatus(participantId: string): Promise<SeatStatus | null> {
  return seatStatus(deps, participantId, new Date());
}

export async function isSeatLive(participantId: string): Promise<boolean> {
  const sid = await getSeatSessionId(participantId);
  if (sid === null) return false;
  const session = await getSessionById(sid);
  return session !== null && Date.now() < session.expiresAt.getTime();
}

/** Copy the session's final matches into its pending saved plans. Never rejects. */
export async function recordFinalMatches(sessionId: string): Promise<void> {
  try {
    await finalMatches(deps, sessionId, new Date());
  } catch {
    logEvent("my_plans_snapshot_failed");
  }
}

/** Copy the final matches of a saved seat's session into its pending saved plans. Never rejects. */
export async function recordSeatMatches(participantId: string): Promise<void> {
  try {
    const sid = await getSeatSessionId(participantId);
    if (sid !== null) await finalMatches(deps, sid, new Date());
  } catch {
    logEvent("my_plans_snapshot_failed");
  }
}
