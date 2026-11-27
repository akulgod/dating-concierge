import { isLiveMatch, type SavedAnswer } from "@/lib/core/live-match";
import { checkSwipe, isComplete } from "@/lib/core/swipe";
import type { Progress } from "@/lib/core/session-state";
import { SwipeInputSchema, type SwipeResult } from "@/lib/core/swipe-input";
import type { View } from "@/lib/core/view";

export type SwipeContext = {
  view: View;
  /** null when the link resolves to no session. */
  sessionId: string | null;
  callerId: string | null;
  /** The other participant, only in a pair (groupSize 2) once joined; null otherwise. */
  otherId: string | null;
  groupSize: number;
  /** Counts for groups of 3+ (as loaded, before this swipe); null for pairs and solo. */
  progress: Progress | null;
  round: 1 | 2;
  /** The caller's cards for the current round, in order; [] unless view is swipe. */
  cards: readonly string[];
  /** finishedAt in round 1, round2FinishedAt in round 2. */
  roundFinishedAt: Date | null;
  /** The caller's own swiped ids (all rounds). */
  swipedIds: readonly string[];
};

export type RecordSwipeDeps = {
  loadView(code: string): Promise<SwipeContext>;
  insertSwipe(participantId: string, activityId: string, liked: boolean): Promise<void>;
  markFinished(participantId: string, round: 1 | 2): Promise<void>;
  getSavedAnswers(activityId: string, participantIds: string[]): Promise<Map<string, SavedAnswer>>;
  /** Called after a swipe finished the caller's round; the reply never depends on it. */
  onFinished?(sessionId: string): void;
};

/**
 * Save one swipe and say whether it completed a live match. Acts only when
 * resolveView says `swipe`; the match follows saved answers only
 * and goes only to the second liker; a pass never reads anything;
 * a failed read gives `match: false`; nothing is logged. Only pairs
 * have a live match: in a group or solo nothing of anyone else is read.
 */
export async function handleSwipe(deps: RecordSwipeDeps, input: unknown): Promise<SwipeResult> {
  const parsed = SwipeInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { code, activityId, liked } = parsed.data;

  const ctx = await deps.loadView(code);
  if (ctx.view !== "swipe" || ctx.callerId === null) return { ok: false, reason: "not_allowed" };
  const callerId = ctx.callerId;

  const check = checkSwipe({ finishedAt: ctx.roundFinishedAt }, ctx.cards, activityId);
  if (check !== "ok") return { ok: false, reason: check };

  await deps.insertSwipe(callerId, activityId, liked);
  const finished = isComplete(ctx.cards, [...ctx.swipedIds, activityId]);
  if (finished) await deps.markFinished(callerId, ctx.round);
  if (finished && ctx.sessionId !== null) {
    try {
      deps.onFinished?.(ctx.sessionId);
    } catch {
      // the reply never depends on it
    }
  }

  let match = false;
  if (liked && ctx.groupSize === 2) {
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
  if (ctx.progress !== null) {
    const progress = { ...ctx.progress, count: ctx.progress.count + (finished ? 1 : 0) };
    return { ok: true, finished, match, progress };
  }
  return { ok: true, finished, match };
}
