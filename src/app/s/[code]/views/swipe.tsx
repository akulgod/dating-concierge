import type { DeckActivity } from "@/lib/db/swipes";
import { FinishSwiping } from "./finish-swiping";
import { SwipeDeck } from "./swipe-deck";

// `cards` are the caller's remaining deck cards, in order. Nothing here
// concerns the other person.
export function SwipeView({
  code,
  cards,
  total,
  startIndex,
}: {
  code: string;
  cards: DeckActivity[];
  total: number;
  startIndex: number;
}) {
  if (cards.length === 0) return <FinishSwiping code={code} />;
  return <SwipeDeck code={code} cards={cards} total={total} startIndex={startIndex} />;
}
