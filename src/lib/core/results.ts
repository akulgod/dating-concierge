export type Results = { matches: string[]; nearMisses: string[] };

/**
 * What the pair gets to see. Matches are deck ids both liked; near-misses are
 * ids exactly one liked, shown only when there are no matches. The output is
 * symmetric in A and B, so it never reveals who liked what.
 */
export function computeResults(
  deck: readonly string[],
  likedA: Iterable<string>,
  likedB: Iterable<string>,
): Results {
  const a = new Set(likedA);
  const b = new Set(likedB);
  const matches = deck.filter((id) => a.has(id) && b.has(id));
  if (matches.length > 0) return { matches, nearMisses: [] };
  const nearMisses = deck.filter((id) => a.has(id) !== b.has(id));
  return { matches, nearMisses };
}
