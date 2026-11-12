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
