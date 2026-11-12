import "server-only";
import { logEvent } from "@/lib/core/log-event";
import { listActiveCatalogue } from "@/lib/db/catalogue";
import { getPicksForBuild, getSessionDeck, resolveStalePick, setDeckIfUnset } from "@/lib/db/picks";
import { getParticipantsAndCaller } from "@/lib/db/sessions";
import { ensureDeck } from "@/lib/flows/ensure-deck";

/** Builds the deck if both people are ready. Never throws; a failed build is repaired by a later call. */
export async function ensureSessionDeck(sessionId: string): Promise<void> {
  try {
    const { participants } = await getParticipantsAndCaller(sessionId, null);
    const creator = participants.find((p) => p.role === "creator");
    if (!creator) return;
    const guest = participants.find((p) => p.role === "guest");
    await ensureDeck(
      { getDeck: getSessionDeck, getPicks: getPicksForBuild, resolveStalePick, listActiveCatalogue, setDeckIfUnset, log: logEvent },
      { sessionId, creatorId: creator.id, guestId: guest?.id ?? null, now: new Date() },
    );
  } catch {
    logEvent("deck_build_failed");
  }
}
