import { isLiveMatch, type SavedAnswer } from "@/lib/core/live-match";
import { checkSwipe, isComplete } from "@/lib/core/swipe";
import { SwipeInputSchema, type SwipeResult } from "@/lib/core/swipe-input";
import type { View } from "@/lib/core/view";

export type SwipeContext = {
  view: View;
  callerId: string | null;
  callerFinishedAt: Date | null;
  /** The other participant of this session, if joined. */
  otherId: string | null;
  /** [] when not built. */
  deck: readonly string[];
  /** The caller's own swiped ids. */
  swipedIds: readonly string[];
};

export type RecordSwipeDeps = {
  loadView(code: string): Promise<SwipeContext>;
  insertSwipe(participantId: string, activityId: string, liked: boolean): Promise<void>;
  markFinished(participantId: string): Promise<void>;
  getSavedAnswers(activityId: string, participantIds: string[]): Promise<Map<string, SavedAnswer>>;
};

/**
 * Save one swipe and say whether it completed a live match. Acts only when
 * resolveView says `swipe`; the match follows saved answers only (live-match R2)
 * and goes only to the second liker (R1, R3); a pass never reads anything (R4);
 * a failed read gives `match: false` (R11); nothing is logged (R14).
 */
export async function handleSwipe(deps: RecordSwipeDeps, input: unknown): Promise<SwipeResult> {
  const parsed = SwipeInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { code, activityId, liked } = parsed.data;

  const ctx = await deps.loadView(code);
  if (ctx.view !== "swipe" || ctx.callerId === null) return { ok: false, reason: "not_allowed" };
  const callerId = ctx.callerId;

  const check = checkSwipe({ finishedAt: ctx.callerFinishedAt }, ctx.deck, activityId);
  if (check !== "ok") return { ok: false, reason: check };

  await deps.insertSwipe(callerId, activityId, liked);
  const finished = isComplete(ctx.deck, [...ctx.swipedIds, activityId]);
  if (finished) await deps.markFinished(callerId);

  let match = false;
  if (liked) {
    try {
      const ids = ctx.otherId ? [callerId, ctx.otherId] : [callerId];
      const answers = await deps.getSavedAnswers(activityId, ids);
      match =
        ctx.otherId !== null &&
        isLiveMatch(answers.get(callerId) ?? null, answers.get(ctx.otherId) ?? null);
    } catch {
      match = false;
    }
  }
  return { ok: true, finished, match };
}
