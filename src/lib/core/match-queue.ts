// Pop-up queue for live "It's a match!" (live-match R8, R12).
// R8: each match shows once per page load, one at a time, in deck order (saves drain in deck order).
// R12: finishing (or refreshing) is deferred until the last pop-up closes.
// Nothing is persisted (R14). Immutable and free of React.
import type { SwipeResult } from "./swipe-input";

export type AfterPopups = "none" | "done" | "refresh";
export type MatchQueue = {
  shown: ReadonlySet<string>;
  queue: readonly string[];
  after: AfterPopups;
};

export const EMPTY_MATCH_QUEUE: MatchQueue = { shown: new Set(), queue: [], after: "none" };

/** Enqueue activityId only if result is { ok: true, match: true } and it was never shown on this mount. */
export function addMatch(q: MatchQueue, activityId: string, result: SwipeResult): MatchQueue {
  if (!result.ok || !result.match || q.shown.has(activityId)) return q;
  return {
    ...q,
    shown: new Set([...q.shown, activityId]),
    queue: [...q.queue, activityId],
  };
}

/** The pop-up to show now (queue head), or null. */
export function currentMatch(q: MatchQueue): string | null {
  return q.queue[0] ?? null;
}

/** The save queue ran dry and wants `next`. Runs now if no pop-up is pending; otherwise deferred ("done" wins over "refresh"). */
export function deckSettled(
  q: MatchQueue,
  next: "done" | "refresh",
): { q: MatchQueue; runNow: AfterPopups } {
  if (q.queue.length === 0) return { q, runNow: next };
  return { q: { ...q, after: q.after === "done" ? "done" : next }, runNow: "none" };
}

/** Close the current pop-up. When the queue empties, returns the deferred step and resets `after` to "none". */
export function dismissMatch(q: MatchQueue): { q: MatchQueue; runNow: AfterPopups } {
  if (q.queue.length === 0) return { q, runNow: "none" };
  const rest = { ...q, queue: q.queue.slice(1) };
  if (rest.queue.length === 0) return { q: { ...rest, after: "none" }, runNow: q.after };
  return { q: rest, runNow: "none" };
}
