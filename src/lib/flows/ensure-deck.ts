// Builds the session deck exactly once, and only when both people's picks are ready (spec R11, R14, R25).
// No server-only import and no db imports: dependencies are injected so this is unit-testable.
import { selectSharedDeck, type DeckCandidate } from "@/lib/core/select-deck";
import type { LogEvent } from "@/lib/core/log-event";

export const PICK_STALE_MS = 30_000;

export type StoredPick = { participantId: string; categories: string[]; matchedIds: string[] | null; createdAt: Date };

export type EnsureDeckDeps = {
  getDeck(sessionId: string): Promise<string[] | null>;
  getPicks(participantIds: string[]): Promise<StoredPick[]>;
  resolveStalePick(participantId: string): Promise<void>;
  listActiveCatalogue(): Promise<DeckCandidate[]>;
  setDeckIfUnset(sessionId: string, deck: string[]): Promise<"set" | "already_set">;
  log(event: LogEvent): void;
};
export type EnsureDeckInput = { sessionId: string; creatorId: string; guestId: string | null; now: Date };
export type EnsureDeckResult = "built" | "already_built" | "not_ready" | "no_activities";

export async function ensureDeck(deps: EnsureDeckDeps, input: EnsureDeckInput): Promise<EnsureDeckResult> {
  const { sessionId, creatorId, guestId, now } = input;
  if (guestId === null) return "not_ready";
  if ((await deps.getDeck(sessionId)) !== null) return "already_built";

  const picks = await deps.getPicks([creatorId, guestId]);
  const creatorPick = picks.find((p) => p.participantId === creatorId);
  const guestPick = picks.find((p) => p.participantId === guestId);
  if (!creatorPick || !guestPick) return "not_ready";

  // A pick whose text step may still be running is never used, unless it is stale.
  const resolved: string[][] = [];
  for (const pick of [creatorPick, guestPick]) {
    if (pick.matchedIds !== null) {
      resolved.push(pick.matchedIds);
    } else if (now.getTime() - pick.createdAt.getTime() >= PICK_STALE_MS) {
      await deps.resolveStalePick(pick.participantId);
      deps.log("deck_stale_pick_resolved");
      resolved.push([]);
    } else {
      return "not_ready";
    }
  }

  const catalogue = await deps.listActiveCatalogue();
  if (catalogue.length === 0) {
    deps.log("deck_no_active");
    return "no_activities";
  }

  const deck = selectSharedDeck(
    catalogue,
    { categories: creatorPick.categories, matchedIds: resolved[0] },
    { categories: guestPick.categories, matchedIds: resolved[1] },
    sessionId,
  );
  return (await deps.setDeckIfUnset(sessionId, deck)) === "set" ? "built" : "already_built";
}
