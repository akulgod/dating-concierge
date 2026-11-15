// Builds a deck from interests (spec R12, R13; async-swipe R5, R6).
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

// Legacy two-person deck: still used by flows/ensure-deck.ts until T08 deletes both.
export function selectSharedDeck(
  catalogue: readonly DeckCandidate[],
  creator: Interest,
  guest: Interest,
  seed: string,
): string[] {
  const rng = seededRandom(seed);
  const eligible = catalogue
    .filter((a) => a.active)
    .sort((a, b) => a.position - b.position);

  const rank = new Map<string, number>();
  shuffle(eligible, rng).forEach((a, i) => rank.set(a.id, i));

  // Round-robin across categories (in order of first appearance by rank).
  const rotate = (items: readonly DeckCandidate[]): DeckCandidate[] => {
    const sorted = [...items].sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
    const groups = new Map<string, DeckCandidate[]>();
    for (const a of sorted) {
      const g = groups.get(a.category);
      if (g) g.push(a);
      else groups.set(a.category, [a]);
    }
    const lists = [...groups.values()];
    const out: DeckCandidate[] = [];
    for (let i = 0; out.length < sorted.length; i++) {
      for (const l of lists) if (i < l.length) out.push(l[i]);
    }
    return out;
  };

  const typed = (p: Interest, a: DeckCandidate) => p.matchedIds.includes(a.id);
  const interested = (p: Interest, a: DeckCandidate) =>
    p.categories.includes(a.category) || typed(p, a);
  const typedFirst = (
    items: readonly DeckCandidate[],
    isTyped: (a: DeckCandidate) => boolean,
  ) => [
    ...rotate(items.filter(isTyped)),
    ...rotate(items.filter((a) => !isTyped(a))),
  ];

  const both = typedFirst(
    eligible.filter((a) => interested(creator, a) && interested(guest, a)),
    (a) => typed(creator, a) || typed(guest, a),
  );
  const c = typedFirst(
    eligible.filter((a) => interested(creator, a) && !interested(guest, a)),
    (a) => typed(creator, a),
  );
  const g = typedFirst(
    eligible.filter((a) => !interested(creator, a) && interested(guest, a)),
    (a) => typed(guest, a),
  );

  const creatorFirst = rng() < 0.5;
  const [x, y] = creatorFirst ? [c, g] : [g, c];
  const alternated: DeckCandidate[] = [];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (i < x.length) alternated.push(x[i]);
    if (i < y.length) alternated.push(y[i]);
  }

  const neither = rotate(
    eligible.filter((a) => !interested(creator, a) && !interested(guest, a)),
  );

  const picked = [...both, ...alternated, ...neither].slice(0, DECK_SIZE);
  return shuffle(picked, rng).map((a) => a.id);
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
