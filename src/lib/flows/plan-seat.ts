// Read-only answers about a saved seat: its status right now (for My Plans) and the
// session's final matches (for the snapshot). Mirrors loadSessionView's reads without
// any write, so it can run for a seat that isn't the current visitor.
import type { PlaceKind } from "@/lib/core/places";
import type { SeatStatus } from "@/lib/core/plan-handoff";
import { planStatus } from "@/lib/core/plan-handoff";
import type { PoolCardRef } from "@/lib/core/place-view";
import { isPoolStuck } from "@/lib/core/pool-state";
import {
  deriveSessionState,
  needsLikes,
  type SessionState,
  type SessionStateInput,
  type StateParticipant,
} from "@/lib/core/session-state";

export type SeatSession = {
  id: string;
  code: string;
  deck: string[] | null;
  expiresAt: Date;
  areaText: string | null;
  poolStatus: "pending" | "built" | "fallback" | null;
  groupSize: number;
};

export type SeatDeps = {
  getSeatSessionId(participantId: string): Promise<string | null>;
  getSessionById(id: string): Promise<SeatSession | null>;
  /** In join order. */
  getParticipants(sessionId: string): Promise<StateParticipant[]>;
  getPickSubmittedAt(ids: string[]): Promise<Date[]>;
  getPoolCardIds(sessionId: string): Promise<string[]>;
  getPickDecks(ids: string[]): Promise<Map<string, string[] | null>>;
  getSwipedIds(participantId: string): Promise<string[]>;
  getLikedIds(ids: string[]): Promise<Map<string, string[]>>;
};

export type SnapshotMatches =
  | { source: "catalogue"; ids: string[] }
  | { source: "places"; ids: string[]; kinds: PlaceKind[] };

export type SnapshotDeps = Omit<SeatDeps, "getSeatSessionId"> & {
  snapshotPending(sessionId: string): Promise<boolean>;
  getPoolCards(sessionId: string, ids: readonly string[]): Promise<PoolCardRef[]>;
  getCatalogueOrder(ids: string[]): Promise<{ id: string }[]>;
  record(sessionId: string, m: SnapshotMatches): Promise<void>;
};

async function stateFor(
  deps: Omit<SeatDeps, "getSeatSessionId">,
  session: SeatSession,
  callerOf: (ps: StateParticipant[]) => string | null,
  now: Date,
): Promise<{ state: SessionState; participants: StateParticipant[] }> {
  const participants = await deps.getParticipants(session.id);
  const ids = participants.map((p) => p.id);

  // A pool stuck pending reads as its fallback; nothing is written here.
  let poolPending = session.poolStatus === "pending";
  if (poolPending && isPoolStuck(await deps.getPickSubmittedAt(ids), session.groupSize, now)) {
    poolPending = false;
  }

  const sharedDeck =
    session.deck ?? (session.poolStatus === "built" ? await deps.getPoolCardIds(session.id) : null);
  const pickDecks = sharedDeck === null ? await deps.getPickDecks(ids) : new Map<string, string[] | null>();

  const callerId = callerOf(participants);
  const swiped = callerId ? await deps.getSwipedIds(callerId) : [];
  const base: Omit<SessionStateInput, "likes"> = {
    session: { expiresAt: session.expiresAt, groupSize: session.groupSize, sharedDeck, poolPending },
    participants,
    callerId,
    pickDecks,
    callerSwipedIds: swiped,
    now,
    skipShare: false,
  };
  const likes = needsLikes(base) ? await deps.getLikedIds(ids) : null;
  return { state: deriveSessionState({ ...base, likes }), participants };
}

export async function seatStatus(deps: SeatDeps, participantId: string, now: Date): Promise<SeatStatus | null> {
  const sid = await deps.getSeatSessionId(participantId);
  if (sid === null) return null;
  const session = await deps.getSessionById(sid);
  if (!session || now.getTime() >= session.expiresAt.getTime()) return null;
  const { state, participants } = await stateFor(deps, session, () => participantId, now);
  const status = planStatus(state.view);
  if (status === null) return null;
  return {
    code: session.code,
    areaText: session.areaText,
    status,
    joined: participants.length,
    groupSize: session.groupSize,
  };
}

export async function finalMatches(
  deps: SnapshotDeps,
  sessionId: string,
  now: Date,
): Promise<"nothing_pending" | "gone" | "not_final" | "recorded"> {
  if (!(await deps.snapshotPending(sessionId))) return "nothing_pending";
  const session = await deps.getSessionById(sessionId);
  if (!session || now.getTime() >= session.expiresAt.getTime()) return "gone";
  const { state } = await stateFor(deps, session, (ps) => ps[0]?.id ?? null, now);
  if (state.view !== "results" || state.results === null) return "not_final";
  const matches = state.results.matches;
  if (session.poolStatus === "built") {
    const refs = await deps.getPoolCards(session.id, matches);
    await deps.record(session.id, {
      source: "places",
      ids: refs.map((r) => r.placeId),
      kinds: refs.map((r) => r.kind),
    });
  } else {
    const rows = await deps.getCatalogueOrder(matches);
    await deps.record(session.id, { source: "catalogue", ids: rows.map((r) => r.id) });
  }
  return "recorded";
}
