import type { Progress } from "@/lib/core/session-state";
import type { DeckActivity } from "@/lib/db/swipes";
import { FinishSwiping } from "./finish-swiping";
import { SwipeDeck } from "./swipe-deck";
import type { PlaceDeck } from "./use-place-views";

// `cards` are the caller's remaining deck cards, in order. Nothing here
// concerns the other person.
export function SwipeView({
  code,
  cards,
  total,
  startIndex,
  round,
  places,
  progress,
}: {
  code: string;
  cards: DeckActivity[];
  total: number;
  startIndex: number;
  round: 1 | 2;
  places?: PlaceDeck;
  progress?: Progress;
}) {
  const note =
    round === 2 ? <p className="text-body text-ink-muted">No match yet. Here are a few more ideas.</p> : null;
  if (cards.length === 0)
    return (
      <>
        {note}
        <FinishSwiping code={code} />
      </>
    );
  // Keyed on the cards: router.refresh() keeps client state, so a new set of
  // remaining cards must remount the deck rather than reuse a stale index.
  return (
    <>
      {note}
      <SwipeDeck
        key={cards.map((c) => c.id).join(",")}
        code={code}
        cards={cards}
        total={total}
        startIndex={startIndex}
        places={places}
        initialProgress={progress}
      />
    </>
  );
}
