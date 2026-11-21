// Pure round rules for per-person decks (.claude/features/async-swipe/spec.md
// R8–R11, R17; N-person versions: plan-setup R19–R22). No database, no I/O: callers pass decks, likes and timestamps.

import { matchThreshold } from "./group";

/** Round-2 cards for person `index`: everyone else's cards in join order, minus their own deck, first occurrences. */
export function round2CardsFor(index: number, decks: readonly (readonly string[])[]): string[] {
  const own = new Set(decks[index]);
  const seen = new Set<string>();
  const out: string[] = [];
  decks.forEach((deck, j) => {
    if (j === index) return;
    for (const id of deck) {
      if (own.has(id) || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
  });
  return out;
}

/** Pair case: otherDeck minus ownDeck, in otherDeck's order (R9). */
export function round2Cards(ownDeck: readonly string[], otherDeck: readonly string[]): string[] {
  return round2CardsFor(0, [ownDeck, otherDeck]);
}

/** True when some card has at least T(n) likes from people who had it in their own deck. Round-2 likes never count. */
export function hasRound1MatchIn(
  decks: readonly (readonly string[])[],
  likes: readonly Iterable<string>[],
  n: number,
): boolean {
  const deckSets = decks.map((d) => new Set(d));
  const likeSets = likes.map((l) => new Set(l));
  const threshold = matchThreshold(n);
  const candidates = new Set(decks.flat());
  for (const id of candidates) {
    let count = 0;
    for (let p = 0; p < deckSets.length; p++) {
      if (deckSets[p].has(id) && likeSets[p]?.has(id)) count++;
    }
    if (count >= threshold) return true;
  }
  return false;
}

/** Pair case (R8). */
export function hasRound1Match(
  creatorDeck: readonly string[],
  guestDeck: readonly string[],
  creatorLiked: Iterable<string>,
  guestLiked: Iterable<string>,
): boolean {
  return hasRound1MatchIn([creatorDeck, guestDeck], [creatorLiked, guestLiked], 2);
}

/** All decks concatenated, first occurrences only. Results pool (R11). */
export function unionAll(decks: readonly (readonly string[])[]): string[] {
  return [...new Set(decks.flat())];
}

/** Pair case: a, then b's ids not in a. */
export function unionDecks(a: readonly string[], b: readonly string[]): string[] {
  return unionAll([a, b]);
}

export type FinishTimes = { finishedAt: Date; round2FinishedAt: Date | null };

/**
 * R17 for n people: whether the caller finished last. Only meaningful on results.
 * final(p) = round1Match ? p.finishedAt
 *          : p.round2FinishedAt ?? (p's round 2 empty ? max finishedAt over everyone : p.finishedAt)
 * Compare (final, finishedAt) lexicographically; the caller is last iff its key is >= everyone else's
 * (a full tie gives both true).
 */
export function isLastFinisherAmong(
  callerIndex: number,
  people: readonly FinishTimes[],
  round1Match: boolean,
  round2Empty: readonly boolean[],
): boolean {
  // An empty round 2 is finished the moment it starts: when the last person finished round 1 (R10).
  const round2Start = Math.max(...people.map((p) => p.finishedAt.getTime()));
  const final = (p: FinishTimes, empty: boolean) => {
    if (round1Match) return p.finishedAt.getTime();
    if (p.round2FinishedAt !== null) return p.round2FinishedAt.getTime();
    return empty ? round2Start : p.finishedAt.getTime();
  };
  const callerFinal = final(people[callerIndex], round2Empty[callerIndex]);
  const callerStart = people[callerIndex].finishedAt.getTime();
  return people.every((p, j) => {
    if (j === callerIndex) return true;
    const f = final(p, round2Empty[j]);
    if (callerFinal !== f) return callerFinal > f;
    return callerStart >= p.finishedAt.getTime();
  });
}

/** Pair case (R17). */
export function isLastFinisher(
  caller: FinishTimes,
  other: FinishTimes,
  round1Match: boolean,
  callerRound2Empty: boolean,
  otherRound2Empty: boolean,
): boolean {
  return isLastFinisherAmong(0, [caller, other], round1Match, [callerRound2Empty, otherRound2Empty]);
}
