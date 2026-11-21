import type { LogEvent } from "@/lib/core/log-event";
import { chipsMatchSet, PicksInputSchema } from "@/lib/core/picks-input";
import type { ChipSet } from "@/lib/core/places";
import { keepableFreeText } from "@/lib/core/text-checks";
import type { View } from "@/lib/core/view";

export type SubmitPicksDeps = {
  loadView(code: string): Promise<{
    view: View;
    sessionId: string | null;
    participantId: string | null;
    chipSet: ChipSet;
    poolPending: boolean;
  }>;
  claim(participantId: string, categories: string[], pending: boolean): Promise<"claimed" | "exists">;
  matchInterests(text: string, sessionId: string, places: boolean): Promise<{ ids: string[]; query: string | null }>;
  fill(participantId: string, f: { matchedIds: string[]; freeText: string | null; query: string | null }): Promise<void>;
  ensureDeck(participantId: string): Promise<void>;
  schedulePoolBuild(sessionId: string): void;
  log(event: LogEvent): void;
};

export type SubmitPicksOutcome = "invalid" | "failed" | "done";

/**
 * Validate, claim the picks row (first submission wins, so at most one LLM call
 * per participant), match the free text (passing the session id for the optional llm-call-log), store ids only, then try to build the
 * deck. Never logs errors or text.
 */
export async function handlePicksSubmission(
  deps: SubmitPicksDeps,
  raw: { code: unknown; categories: unknown; text: unknown },
): Promise<SubmitPicksOutcome> {
  const parsed = PicksInputSchema.safeParse(raw);
  if (!parsed.success) return "invalid";
  const { code, categories, text } = parsed.data;

  let sessionId: string;
  let participantId: string;
  let poolPending: boolean;
  try {
    const v = await deps.loadView(code);
    if (v.view !== "picks" || !v.participantId || !v.sessionId) return "done";
    sessionId = v.sessionId;
    participantId = v.participantId;
    poolPending = v.poolPending;
    if (!chipsMatchSet(categories, v.chipSet)) return "invalid";
    if ((await deps.claim(participantId, categories, text !== null)) === "exists") return "done";
  } catch {
    deps.log("picks_failed");
    return "failed";
  }

  if (text !== null) {
    let found: { ids: string[]; query: string | null };
    try {
      found = await deps.matchInterests(text, sessionId, poolPending);
    } catch {
      deps.log("picks_match_failed");
      found = { ids: [], query: null };
    }
    try {
      await deps.fill(participantId, {
        matchedIds: found.ids,
        freeText: poolPending ? keepableFreeText(text) : null,
        query: poolPending ? found.query : null,
      });
    } catch {
      deps.log("picks_fill_failed");
    }
  }

  try {
    await deps.ensureDeck(participantId);
  } catch {
    deps.log("deck_build_failed");
  }
  if (poolPending) {
    try {
      deps.schedulePoolBuild(sessionId);
    } catch {
      deps.log("places_build_failed");
    }
  }
  return "done";
}
