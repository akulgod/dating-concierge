import type { Category } from "@/lib/core/categories";
import type { LogEvent } from "@/lib/core/log-event";
import { PicksInputSchema } from "@/lib/core/picks-input";
import type { View } from "@/lib/core/view";

export type SubmitPicksDeps = {
  loadView(code: string): Promise<{ view: View; sessionId: string | null; participantId: string | null }>;
  claim(participantId: string, categories: Category[], pending: boolean): Promise<"claimed" | "exists">;
  matchInterests(text: string, sessionId: string): Promise<string[]>;
  fill(participantId: string, matchedIds: string[]): Promise<void>;
  ensureDeck(participantId: string): Promise<void>;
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
  try {
    const v = await deps.loadView(code);
    if (v.view !== "picks" || !v.participantId || !v.sessionId) return "done";
    sessionId = v.sessionId;
    participantId = v.participantId;
    if ((await deps.claim(participantId, categories, text !== null)) === "exists") return "done";
  } catch {
    deps.log("picks_failed");
    return "failed";
  }

  if (text !== null) {
    let ids: string[];
    try {
      ids = await deps.matchInterests(text, sessionId);
    } catch {
      deps.log("picks_match_failed");
      ids = [];
    }
    try {
      await deps.fill(participantId, ids);
    } catch {
      deps.log("picks_fill_failed");
    }
  }

  try {
    await deps.ensureDeck(participantId);
  } catch {
    deps.log("deck_build_failed");
  }
  return "done";
}
