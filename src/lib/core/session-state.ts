// deriveSessionState: pure turn of raw session rows into what one caller sees
// (view, round, their cards, group progress) plus the server-only decks.
// Spec: R1, R4, R7–R15, R17, R21, R22 (.claude/features/async-swipe/spec.md);
// N people: R13, R15, R18, R21, R22, R24–R26, R28, R33, D18, D19 (.claude/features/plan-setup/spec.md).
import { groupKind, type GroupKind } from "./group";
import { computeGroupResults, type Results } from "./results";
import { hasRound1MatchIn, isLastFinisherAmong, round2CardsFor, unionAll } from "./rounds";
import { resolveView, type Role, type View } from "./view";

export type StateParticipant = { id: string; role: Role; finishedAt: Date | null; round2FinishedAt: Date | null };

export type SessionStateInput = {
  /** groupSize is N (plan-setup R10). */
  session: {
    expiresAt: Date;
    groupSize: number;
    sharedDeck: readonly string[] | null;
    poolPending?: boolean;
  } | null;
  /** Everyone in the session, in join order (round 2 order depends on it, plan-setup R25). */
  participants: readonly StateParticipant[];
  callerId: string | null;
  /** participant id → their picks.deck (null = submitted, not built). Absent key = no picks. Ignored when sharedDeck is set. */
  pickDecks: ReadonlyMap<string, readonly string[] | null>;
  /** The caller's own swiped activity ids. */
  callerSwipedIds: readonly string[];
  /** participant id → liked ids, for every participant. Must be null unless needsLikes(input) is true. */
  likes: ReadonlyMap<string, readonly string[]> | null;
  now: Date;
  skipShare: boolean;
};

/** Group-only progress counts (plan-setup R13, R33). Never says who. */
export type Progress = { size: number; here: number; count: number; kind: "finished" | "picked" };

/** True while the pool builds and every seat has picked: nothing left to wait on or nudge. */
export function everyonePicked(progress: Progress | null): boolean {
  return progress !== null && progress.kind === "picked" && progress.count === progress.size;
}

export type SessionState = {
  view: View;
  /** 1 while caller.finishedAt is null, else 2. */
  round: 1 | 2;
  /** The caller's whole current-round card list, in order; [] unless view === "swipe". */
  cards: string[];
  /** cards minus callerSwipedIds, in order. */
  remaining: string[];
  /** Server-only. participant id → their deck (the shared deck for everyone in shared-deck sessions). */
  decks: ReadonlyMap<string, readonly string[] | null>;
  /** results only: isLastFinisherAmong for the caller; false on every other view and for solo. */
  finishedLast: boolean;
  /** results only: matches and near-misses over all decks; null on every other view. Only the overlap, never per-person likes. */
  results: Results | null;
  /** Groups of 3 or more on swipe, waiting and waiting_pool only; null otherwise (pairs and solo never). */
  progress: Progress | null;
  /** Every seat is taken (false when there is no session). */
  full: boolean;
  /** solo / pair / group by the session's size; "pair" when there is no session. */
  kind: GroupKind;
  /** Pairs only: the other participant's id, for the live match. Null for solo, groups and non-participants. */
  otherId: string | null;
};

/**
 * True only when the session exists and isn't expired, the caller is a participant,
 * the group is full and everyone has finished round 1. Only then may likes be loaded.
 */
export function needsLikes(input: Omit<SessionStateInput, "likes">): boolean {
  const { session, participants } = input;
  if (!session) return false;
  if (input.now.getTime() >= session.expiresAt.getTime()) return false;
  if (!participants.some((p) => p.id === input.callerId)) return false;
  return participants.length === session.groupSize && participants.every((p) => p.finishedAt !== null);
}

/**
 * R13, R33, D18: how many are here and how many finished the current round (or
 * picked, while the pool is pending). Groups of 3 or more only, on the screens
 * that show counts.
 */
export function groupProgress(i: {
  groupSize: number;
  view: View;
  participants: readonly { finishedAt: Date | null; round2FinishedAt: Date | null; round2Empty: boolean }[];
  pickedCount: number;
  round1Match: boolean | null;
}): Progress | null {
  if (i.groupSize < 3) return null;
  if (i.view !== "swipe" && i.view !== "waiting" && i.view !== "waiting_pool") return null;
  const size = i.groupSize;
  const here = i.participants.length;
  if (i.view === "waiting_pool") return { size, here, count: i.pickedCount, kind: "picked" };
  // D18: the count restarts at 0 when round 2 starts.
  const round2 = here === size && i.participants.every((p) => p.finishedAt !== null) && i.round1Match === false;
  const count = round2
    ? i.participants.filter((p) => p.round2FinishedAt !== null || p.round2Empty).length
    : i.participants.filter((p) => p.finishedAt !== null).length;
  return { size, here, count, kind: "finished" };
}

export function deriveSessionState(input: SessionStateInput): SessionState {
  const { session, participants, pickDecks } = input;
  const groupSize = session?.groupSize ?? 0;
  const likesAllowed = needsLikes(input);
  // Defence in depth: likes passed when they mustn't be loaded are ignored.
  const likes = likesAllowed ? input.likes : null;

  const deckList = participants.map((p) => session?.sharedDeck ?? pickDecks.get(p.id) ?? null);
  const decks = new Map(participants.map((p, i) => [p.id, deckList[i]] as const));
  const allDecks = deckList.every((d) => d !== null);
  const builtDecks = deckList.map((d) => d ?? []);
  const likeList = likes ? participants.map((p) => likes.get(p.id) ?? []) : [];

  const callerIndex = participants.findIndex((p) => p.id === input.callerId);
  const caller = callerIndex >= 0 ? participants[callerIndex] : null;
  const callerDeck = caller ? deckList[callerIndex] : null;

  const round1Match = likes && allDecks ? hasRound1MatchIn(builtDecks, likeList, groupSize) : null;

  const r2 = participants.map((_, i) => (allDecks ? round2CardsFor(i, builtDecks) : []));
  const round2Empty = r2.map((cards) => cards.length === 0);
  const viewParticipants = participants.map((p, i) => ({ ...p, round2Empty: round2Empty[i] }));

  const callerDeckSet = new Set(callerDeck ?? []);
  const swiped = new Set(input.callerSwipedIds);
  const callerSwipeCount = [...swiped].filter((id) => callerDeckSet.has(id)).length;

  const view = resolveView({
    session: session && { expiresAt: session.expiresAt, groupSize },
    participants: viewParticipants,
    callerId: caller?.id ?? null,
    callerSwipeCount,
    now: input.now,
    skipShare: input.skipShare,
    sharedDeck: session?.sharedDeck != null,
    callerDeckBuilt: callerDeck !== null,
    callerSubmittedPicks: caller ? pickDecks.has(caller.id) : false,
    round1Match,
    poolPending: session?.poolPending ?? false,
  });

  const round: 1 | 2 = caller?.finishedAt == null ? 1 : 2;
  const cards = view === "swipe" ? [...(round === 1 ? (callerDeck ?? []) : r2[callerIndex])] : [];
  const remaining = cards.filter((id) => !swiped.has(id));

  // R22: solo never gets the nudge. On results everyone has finishedAt (resolveView rule 8).
  const finishedLast =
    view === "results" && groupSize >= 2 && participants.every((p) => p.finishedAt !== null)
      ? isLastFinisherAmong(
          callerIndex,
          participants.map((p) => ({ finishedAt: p.finishedAt as Date, round2FinishedAt: p.round2FinishedAt })),
          round1Match === true,
          round2Empty,
        )
      : false;

  const results =
    view === "results" && likes ? computeGroupResults(unionAll(builtDecks), likeList, groupSize) : null;

  const progress = groupProgress({
    groupSize,
    view,
    participants: viewParticipants,
    pickedCount: participants.filter((p) => pickDecks.has(p.id)).length,
    round1Match,
  });

  const full = session !== null && participants.length >= groupSize;
  const kind = session ? groupKind(groupSize) : "pair";
  const otherId =
    kind === "pair" && caller ? (participants.find((p) => p.id !== caller.id)?.id ?? null) : null;

  return { view, round, cards, remaining, decks, finishedLast, results, progress, full, kind, otherId };
}
