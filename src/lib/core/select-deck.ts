// Builds one participant's deck from their own picks (async-swipe R5, R6).
// Pure and deterministic: the same inputs and seed always give the same deck.
import { seededRandom } from "./random";

export const DECK_SIZE = 5;

export type DeckCandidate = {
  id: string;
  category: string;
  position: number;
  active: boolean;
};
export type Interest = {
  categories: readonly string[];
  matchedIds: readonly string[];
};

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** One person's deck from their own picks only (async-swipe R5, R6). */
export function selectDeck(
  catalogue: readonly DeckCandidate[],
  interest: Interest,
  seed: string,
): string[] {
  const rng = seededRandom(seed);
  const eligible = catalogue
    .filter((a) => a.active)
    .sort((a, b) => a.position - b.position);

  const rank = new Map<string, number>();
  shuffle(eligible, rng).forEach((a, i) => rank.set(a.id, i));

  const deck: DeckCandidate[] = [];
  const inDeck = new Set<string>();
  const perCategory = new Map<string, number>();

  // Take cards from the pool, always from the category with the fewest cards
  // in the deck so far (ties: the category whose best card ranks lowest).
  const fill = (pool: readonly DeckCandidate[]) => {
    while (deck.length < DECK_SIZE) {
      let best: DeckCandidate | undefined;
      for (const a of pool) {
        if (inDeck.has(a.id)) continue;
        if (!best) {
          best = a;
          continue;
        }
        const na = perCategory.get(a.category) ?? 0;
        const nb = perCategory.get(best.category) ?? 0;
        if (
          na < nb ||
          (na === nb && rank.get(a.id)! < rank.get(best.id)!)
        ) {
          best = a;
        }
      }
      if (!best) return;
      deck.push(best);
      inDeck.add(best.id);
      perCategory.set(best.category, (perCategory.get(best.category) ?? 0) + 1);
    }
  };

  fill(eligible.filter((a) => interest.matchedIds.includes(a.id)));
  fill(eligible.filter((a) => interest.categories.includes(a.category)));
  fill(eligible);

  return shuffle(deck, rng).map((a) => a.id);
}
