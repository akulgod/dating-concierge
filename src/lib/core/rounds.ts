// Pure round rules for per-person decks (.claude/features/async-swipe/spec.md
// R8–R11, R17). No database, no I/O: callers pass decks, likes and timestamps.

/** Round-2 cards for the owner of `ownDeck`: otherDeck minus ownDeck, in otherDeck's order (R9). */
export function round2Cards(ownDeck: readonly string[], otherDeck: readonly string[]): string[] {
  const own = new Set(ownDeck);
  return otherDeck.filter((id) => !own.has(id));
}

/** True when some id in BOTH decks is in both like lists (R8). Likes outside the intersection are ignored. */
export function hasRound1Match(
  creatorDeck: readonly string[],
  guestDeck: readonly string[],
  creatorLiked: Iterable<string>,
  guestLiked: Iterable<string>,
): boolean {
  const inGuestDeck = new Set(guestDeck);
  const a = new Set(creatorLiked);
  const b = new Set(guestLiked);
  return creatorDeck.some((id) => inGuestDeck.has(id) && a.has(id) && b.has(id));
}

/** a, then b's ids not in a. Results pool (R11). */
export function unionDecks(a: readonly string[], b: readonly string[]): string[] {
  const seen = new Set(a);
  return [...a, ...b.filter((id) => !seen.has(id))];
}

export type FinishTimes = { finishedAt: Date; round2FinishedAt: Date | null };

/**
 * R17: whether `caller` finished last. Only meaningful on results.
 * final(p) = round1Match ? p.finishedAt
 *          : p.round2FinishedAt ?? (pRound2Empty ? max(caller.finishedAt, other.finishedAt) : p.finishedAt)
 * Compare (final, finishedAt) lexicographically; caller is last iff callerKey >= otherKey (a full tie gives both true).
 */
export function isLastFinisher(
  caller: FinishTimes,
  other: FinishTimes,
  round1Match: boolean,
  callerRound2Empty: boolean,
  otherRound2Empty: boolean,
): boolean {
  // An empty round 2 is finished the moment it starts: when the later of the two finished round 1 (R10).
  const round2Start = Math.max(caller.finishedAt.getTime(), other.finishedAt.getTime());
  const final = (p: FinishTimes, empty: boolean) => {
    if (round1Match) return p.finishedAt.getTime();
    if (p.round2FinishedAt !== null) return p.round2FinishedAt.getTime();
    return empty ? round2Start : p.finishedAt.getTime();
  };
  const callerFinal = final(caller, callerRound2Empty);
  const otherFinal = final(other, otherRound2Empty);
  if (callerFinal !== otherFinal) return callerFinal > otherFinal;
  return caller.finishedAt.getTime() >= other.finishedAt.getTime();
}
