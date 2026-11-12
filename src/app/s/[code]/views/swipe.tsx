import { Placeholder } from "./ui";

// Placeholder: T06 builds the swipe deck. It receives only the caller's own position.
export function SwipeView({ cardIndex, deckLength }: { cardIndex: number; deckLength: number }) {
  return (
    <Placeholder task="T06" view="swipe">
      Card {cardIndex + 1} of {deckLength}
    </Placeholder>
  );
}
