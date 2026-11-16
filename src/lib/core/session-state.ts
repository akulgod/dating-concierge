// deriveSessionState: pure turn of raw session rows into what one caller sees
// (view, round, their cards) plus the server-only decks. T06/T07 call it.
// Spec: R1, R4, R7–R15, R17, R21, R22 (.claude/features/async-swipe/spec.md).
import { computeResults, type Results } from "./results";
import { hasRound1Match, isLastFinisher, round2Cards, unionDecks } from "./rounds";
import { resolveView, type Role, type View } from "./view";

export type StateParticipant = { id: string; role: Role; finishedAt: Date | null; round2FinishedAt: Date | null };

export type SessionStateInput = {
  session: { expiresAt: Date; sharedDeck: readonly string[] | null; poolPending?: boolean } | null;
  participants: readonly StateParticipant[];
  callerId: string | null;
  /** participant id → their picks.deck (null = submitted, not built). Absent key = no picks. Ignored when sharedDeck is set. */
  pickDecks: ReadonlyMap<string, readonly string[] | null>;
  /** The caller's own swiped activity ids. */
  callerSwipedIds: readonly string[];
  /** participant id → liked ids. Must be null unless needsLikes(input) is true. */
  likes: ReadonlyMap<string, readonly string[]> | null;
  now: Date;
  skipShare: boolean;
};

export type SessionState = {
  view: View;
  /** 1 while caller.finishedAt is null, else 2. */
  round: 1 | 2;
  /** The caller's whole current-round card list, in order; [] unless view === "swipe". */
  cards: string[];
  /** cards minus callerSwipedIds, in order. */
  remaining: string[];
  /** Server-only. Both decks (the shared deck for both in legacy sessions). */
  decks: { creator: string[] | null; guest: string[] | null };
  /** results only: isLastFinisher for the caller; false on every other view. */
  finishedLast: boolean;
  /** results only: matches and near-misses over both decks; null on every other view. Only the overlap, never per-person likes. */
  results: Results | null;
};

function findCallerAndOther(input: Omit<SessionStateInput, "likes">) {
  const caller = input.participants.find((p) => p.id === input.callerId) ?? null;
  const other = caller ? (input.participants.find((p) => p.role !== caller.role) ?? null) : null;
  return { caller, other };
}

/** True only when session exists, not expired, caller and other both exist and both finishedAt are set. */
export function needsLikes(input: Omit<SessionStateInput, "likes">): boolean {
  if (!input.session) return false;
  if (input.now.getTime() >= input.session.expiresAt.getTime()) return false;
  const { caller, other } = findCallerAndOther(input);
  return !!caller && !!other && caller.finishedAt !== null && other.finishedAt !== null;
}

export function deriveSessionState(input: SessionStateInput): SessionState {
  const { session, participants, pickDecks, likes } = input;
  const deckOf = (p: StateParticipant | null | undefined): readonly string[] | null =>
    p ? (session?.sharedDeck ?? pickDecks.get(p.id) ?? null) : null;

  const { caller, other } = findCallerAndOther(input);
  const creator = participants.find((p) => p.role === "creator") ?? null;
  const guest = participants.find((p) => p.role === "guest") ?? null;

  const creatorDeck = deckOf(creator);
  const guestDeck = deckOf(guest);
  const decks = {
    creator: creatorDeck ? [...creatorDeck] : null,
    guest: guestDeck ? [...guestDeck] : null,
  };
  const callerDeck = deckOf(caller);
  const otherDeck = deckOf(other);

  const round1Match =
    caller?.finishedAt && other?.finishedAt && callerDeck && otherDeck && creator && guest && likes
      ? hasRound1Match(
          creatorDeck ?? [],
          guestDeck ?? [],
          likes.get(creator.id) ?? [],
          likes.get(guest.id) ?? [],
        )
      : null;

  const bothDecks = callerDeck && otherDeck;
  const callerR2 = bothDecks ? round2Cards(callerDeck, otherDeck) : [];
  const otherR2 = bothDecks ? round2Cards(otherDeck, callerDeck) : [];

  const callerDeckSet = new Set(callerDeck ?? []);
  const swiped = new Set(input.callerSwipedIds);
  const callerSwipeCount = [...swiped].filter((id) => callerDeckSet.has(id)).length;

  const view = resolveView({
    session: session && { expiresAt: session.expiresAt },
    participants,
    caller,
    callerSwipeCount,
    now: input.now,
    skipShare: input.skipShare,
    sharedDeck: session?.sharedDeck != null,
    callerDeckBuilt: callerDeck !== null,
    callerSubmittedPicks: caller ? pickDecks.has(caller.id) : false,
    round1Match,
    poolPending: session?.poolPending ?? false,
    callerRound2Empty: callerR2.length === 0,
    otherRound2Empty: otherR2.length === 0,
  });

  const round: 1 | 2 = caller?.finishedAt == null ? 1 : 2;
  const cards = view === "swipe" ? [...(round === 1 ? (callerDeck ?? []) : callerR2)] : [];
  const remaining = cards.filter((id) => !swiped.has(id));

  const finishedLast =
    view === "results" && caller?.finishedAt && other?.finishedAt
      ? isLastFinisher(
          { finishedAt: caller.finishedAt, round2FinishedAt: caller.round2FinishedAt },
          { finishedAt: other.finishedAt, round2FinishedAt: other.round2FinishedAt },
          round1Match === true,
          callerR2.length === 0,
          otherR2.length === 0,
        )
      : false;

  const results =
    view === "results" && likes && creator && guest
      ? computeResults(
          unionDecks(creatorDeck ?? [], guestDeck ?? []),
          likes.get(creator.id) ?? [],
          likes.get(guest.id) ?? [],
        )
      : null;

  return { view, round, cards, remaining, decks, finishedLast, results };
}
