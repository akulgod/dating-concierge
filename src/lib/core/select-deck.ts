// Builds the shared deck from both people's interests (spec R12, R13).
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

export function selectDeck(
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
