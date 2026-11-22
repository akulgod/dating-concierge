export type Results = { matches: string[]; nearMisses: string[] };

import { matchThreshold } from "./group";

/**
 * What a group gets to see. Matches are deck ids liked by at least T(n) people;
 * with none, near-misses are the deck ids with the top like count (when above
 * zero). The output never reveals who liked what.
 */
export function computeGroupResults(
  deck: readonly string[],
  likes: readonly Iterable<string>[],
  n: number,
): Results {
  const sets = likes.map((l) => new Set(l));
  const count = (id: string) => sets.reduce((c, s) => c + (s.has(id) ? 1 : 0), 0);
  const threshold = matchThreshold(n);
  const matches = deck.filter((id) => count(id) >= threshold);
  if (matches.length > 0) return { matches, nearMisses: [] };
  const top = deck.reduce((m, id) => Math.max(m, count(id)), 0);
  if (top === 0) return { matches, nearMisses: [] };
  return { matches, nearMisses: deck.filter((id) => count(id) === top) };
}

/** The pair case of computeGroupResults. Symmetric in A and B. */
export function computeResults(
  deck: readonly string[],
  likedA: Iterable<string>,
  likedB: Iterable<string>,
): Results {
  return computeGroupResults(deck, [likedA, likedB], 2);
}
