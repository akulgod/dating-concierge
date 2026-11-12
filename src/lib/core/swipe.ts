// Swipe rules. Spec R8–R10, AT11: no swipes after finishing, only deck cards count.
import { nextCardIndex } from "./deck";

export type SwipeCheck = "ok" | "finished" | "not_in_deck";

/** Whether the caller may record a swipe on this activity. `finished` wins over `not_in_deck`. */
export function checkSwipe(
  caller: { finishedAt: Date | null },
  deck: readonly string[],
  activityId: string,
): SwipeCheck {
  if (caller.finishedAt !== null) return "finished";
  if (!deck.includes(activityId)) return "not_in_deck";
  return "ok";
}

/** True when every deck card has been swiped (ids outside the deck don't count). */
export function isComplete(deck: readonly string[], swipedIds: Iterable<string>): boolean {
  return nextCardIndex(deck, swipedIds) === deck.length;
}
