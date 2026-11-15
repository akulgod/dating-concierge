import "server-only";
import { logEvent } from "@/lib/core/log-event";
import { listActiveCatalogue } from "@/lib/db/catalogue";
import { getPickForBuild, resolveStalePick, setParticipantDeckIfUnset } from "@/lib/db/picks";
import { buildParticipantDeck } from "@/lib/flows/build-participant-deck";

/** Builds this participant's deck if their picks are ready. Never throws; a failed build is repaired by a later load. */
export async function ensureParticipantDeck(participantId: string): Promise<void> {
  try {
    await buildParticipantDeck(
      { getPick: getPickForBuild, resolveStalePick, listActiveCatalogue, setDeckIfUnset: setParticipantDeckIfUnset, log: logEvent },
      { participantId, now: new Date() },
    );
  } catch {
    logEvent("deck_build_failed");
  }
}
