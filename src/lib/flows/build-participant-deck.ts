// Builds one participant's deck from their own picks, plus any unnamed interest sets a solo session carries, exactly once.
// No server-only import and no db imports: dependencies are injected so this is unit-testable.
import type { LogEvent } from "@/lib/core/log-event";
import { mixInChips } from "@/lib/core/mix-in";
import { toCatalogueCategories } from "@/lib/core/places";
import { selectDeck, type DeckCandidate } from "@/lib/core/select-deck";

export const PICK_STALE_MS = 30_000;

export type ParticipantPick = { categories: string[]; matchedIds: string[] | null; createdAt: Date; deck: string[] | null; mixIns: string[][] };

export type BuildDeckDeps = {
  getPick(participantId: string): Promise<ParticipantPick | null>;
  resolveStalePick(participantId: string): Promise<void>;
  listActiveCatalogue(): Promise<DeckCandidate[]>;
  setDeckIfUnset(participantId: string, deck: string[]): Promise<"set" | "already_set">;
  log(event: LogEvent): void;
};
export type BuildDeckResult = "built" | "already_built" | "not_ready" | "no_activities";

export async function buildParticipantDeck(
  deps: BuildDeckDeps,
  input: { participantId: string; now: Date },
): Promise<BuildDeckResult> {
  const { participantId, now } = input;
  const pick = await deps.getPick(participantId);
  if (!pick) return "not_ready";
  if (pick.deck !== null) return "already_built";

  // A pick whose text step may still be running is never used, unless it is stale.
  let matchedIds: string[];
  if (pick.matchedIds !== null) {
    matchedIds = pick.matchedIds;
  } else if (now.getTime() - pick.createdAt.getTime() >= PICK_STALE_MS) {
    await deps.resolveStalePick(participantId);
    deps.log("deck_stale_pick_resolved");
    matchedIds = [];
  } else {
    return "not_ready";
  }

  const catalogue = await deps.listActiveCatalogue();
  if (catalogue.length === 0) {
    deps.log("deck_no_active");
    return "no_activities";
  }

  const deck = selectDeck(catalogue, { categories: toCatalogueCategories(mixInChips(pick.categories, pick.mixIns)), matchedIds }, participantId);
  return (await deps.setDeckIfUnset(participantId, deck)) === "set" ? "built" : "already_built";
}
