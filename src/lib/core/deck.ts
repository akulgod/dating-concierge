// Deck position helpers. Spec R6, R9: reopening a link resumes at the first unswiped card.

/**
 * Index of the first deck card the participant hasn't swiped, or deck.length
 * when every card has been swiped. `swipedIds` are the activity ids already swiped.
 */
export function nextCardIndex(
  deck: readonly string[],
  swipedIds: Iterable<string>,
): number {
  const swiped = new Set(swipedIds);
  const index = deck.findIndex((id) => !swiped.has(id));
  return index === -1 ? deck.length : index;
}

/**
 * The deck snapshot for a new session (R7): ids of the active activities in
 * position order. Pure; the caller supplies the rows.
 */
export function buildDeck(
  activities: readonly { id: string; position: number; active: boolean }[],
): string[] {
  return activities
    .filter((a) => a.active)
    .toSorted((a, b) => a.position - b.position)
    .map((a) => a.id);
}
