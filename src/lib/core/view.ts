// resolveView decides what a session link shows to whoever opened it. It is the
// security boundary for /s/[code]: the page renders only the view returned here,
// and loads per-view data only after this has said that view is allowed.
// Spec: R4–R6, R11, R12, R16, R17 (.claude/features/core-loop/spec.md);
// picks/waiting_picks: R1, R6, R9, R10 (.claude/features/preferences/spec.md);
// rounds and per-person decks: R7–R13, R21 (.claude/features/async-swipe/spec.md).

export type Role = "creator" | "guest";

export type View =
  | "not_found" // unknown code (R17)
  | "expired" // now >= expires_at (R16)
  | "join" // visitor, guest spot still open (R4)
  | "full" // visitor, both spots taken (R5, R6/AT7)
  | "share" // creator, nobody joined, nothing swiped yet (R2)
  | "swipe" // participant with cards left (R6)
  | "waiting" // caller finished, the other hasn't (or hasn't joined) (R11, R12)
  | "results" // both finished (R12)
  | "picks" // participant, no deck yet, hasn't submitted picks
  | "waiting_picks" // submitted picks; deck not built yet
  | "waiting_pool"; // submitted picks; the session's pool isn't decided yet (real-places R13)

export type ViewParticipant = {
  role: Role;
  /** Finished round 1 (or the shared deck in a legacy session). */
  finishedAt: Date | null;
  /** Finished round 2. Null while not reached, not finished, or when round 2 was empty. */
  round2FinishedAt: Date | null;
};

export type ViewInput = {
  session: { expiresAt: Date } | null;
  /** Everyone in the session (at most one per role). */
  participants: readonly ViewParticipant[];
  /** The participant whose cookie token matched, scoped to this session; null for visitors. */
  caller: ViewParticipant | null;
  /** Swipes on the caller's own deck. Only the legacy share rule uses it. */
  callerSwipeCount: number;
  now: Date;
  /** "Start swiping" on the share screen (?swipe=1). Only turns share into swipe, for the creator. */
  skipShare: boolean;
  /** sessions.deck is set: legacy shared-deck session. */
  sharedDeck: boolean;
  /** The caller has a deck: the shared deck, or their own picks.deck. */
  callerDeckBuilt: boolean;
  /** The caller has a picks row. Ignored for visitors. Never the other person's picks (preferences R17). */
  callerSubmittedPicks: boolean;
  /** Only non-null once both participants have finished round 1. */
  round1Match: boolean | null;
  /** Only read when round1Match === false. */
  callerRound2Empty: boolean;
  otherRound2Empty: boolean;
  /** The session has an area and its pool isn't decided (real-places). Absent = false. */
  poolPending?: boolean;
};

export function resolveView(input: ViewInput): View {
  const { session, participants, caller, callerSwipeCount, now, skipShare, sharedDeck, callerDeckBuilt } = input;

  if (!session) return "not_found";
  // Before any participant check: an expired link shows nothing else, even to its participants.
  if (now.getTime() >= session.expiresAt.getTime()) return "expired";

  const guest = participants.find((p) => p.role === "guest") ?? null;

  if (!caller) return guest ? "full" : "join";

  // real-places R13, R14: until the pool is decided nobody swipes, whatever decks exist.
  if (input.poolPending) {
    if (input.callerSubmittedPicks) return "waiting_pool";
    if (caller.role === "creator" && !guest && !skipShare) return "share";
    return "picks";
  }

  // Without a deck there is nothing to swipe, so swipe/waiting/results are
  // unreachable; swipe count and finish markers are ignored here.
  if (!callerDeckBuilt) {
    if (input.callerSubmittedPicks) return "waiting_picks";
    if (caller.role === "creator" && !guest && !skipShare) return "share";
    return "picks";
  }

  // Round 1 (R7): finished_at is the single source of truth for "finished", for
  // both people alike, so the two always agree on what comes next. Only a legacy
  // shared-deck session keeps the share screen once a deck exists (R21).
  if (caller.finishedAt === null) {
    if (sharedDeck && caller.role === "creator" && !guest && callerSwipeCount === 0 && !skipShare) {
      return "share";
    }
    return "swipe";
  }

  const otherRole: Role = caller.role === "creator" ? "guest" : "creator";
  const other = participants.find((p) => p.role === otherRole) ?? null;
  // R8, R13: nothing moves past round 1 until both have finished it. The other
  // person's progress is judged by their markers alone; their swipes are never inputs.
  if (!other || other.finishedAt === null) return "waiting";

  // Fail closed: a caller that hasn't decided the round-1 outcome gets no results or round 2.
  if (input.round1Match === null) return "waiting";
  if (input.round1Match) return "results";

  // R9, R10: no match, so round 2. An empty round 2 is finished as soon as it starts.
  const callerRound2Done = caller.round2FinishedAt !== null || input.callerRound2Empty;
  if (!callerRound2Done) return "swipe";
  // R11, R13: results only once both have finished round 2.
  const otherRound2Done = other.round2FinishedAt !== null || input.otherRound2Empty;
  return otherRound2Done ? "results" : "waiting";
}
