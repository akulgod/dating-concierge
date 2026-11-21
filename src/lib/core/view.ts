// resolveView decides what a session link shows to whoever opened it. It is the
// security boundary for /s/[code]: the page renders only the view returned here,
// and loads per-view data only after this has said that view is allowed.
// Spec: R4–R6, R11, R12, R16, R17 (.claude/features/core-loop/spec.md);
// picks/waiting_picks: R1, R6, R9, R10 (.claude/features/preferences/spec.md);
// rounds and per-person decks: R7–R13, R21 (.claude/features/async-swipe/spec.md);
// N people: R10, R15, R16, R18, R24–R26 (.claude/features/plan-setup/spec.md).

export type Role = "creator" | "guest";

export type View =
  | "not_found" // unknown code (R17)
  | "expired" // now >= expires_at (R16)
  | "join" // visitor, a guest spot still open (R4)
  | "full" // visitor, all N spots taken (R5, R6/AT7; plan-setup R10)
  | "share" // creator, group not full, nothing swiped yet (R2; plan-setup R16)
  | "swipe" // participant with cards left (R6)
  | "waiting" // caller finished, someone else hasn't (or hasn't joined) (R11, R12)
  | "results" // everyone finished (R12; plan-setup R18)
  | "picks" // participant, no deck yet, hasn't submitted picks
  | "waiting_picks" // submitted picks; deck not built yet
  | "waiting_pool"; // submitted picks; the session's pool isn't decided yet (real-places R13)

export type ViewParticipant = {
  id: string;
  role: Role;
  /** Finished round 1 (or the shared deck in a legacy session). */
  finishedAt: Date | null;
  /** Finished round 2. Null while not reached, not finished, or when round 2 was empty. */
  round2FinishedAt: Date | null;
  /** This participant's round 2 has no cards. Only read when round1Match === false. */
  round2Empty: boolean;
};

export type ViewInput = {
  /** groupSize is N: the session is full once N have joined (plan-setup R10). */
  session: { expiresAt: Date; groupSize: number } | null;
  /** Everyone in the session, in join order. */
  participants: readonly ViewParticipant[];
  /** The id of the participant whose cookie token matched, scoped to this session; null for visitors. */
  callerId: string | null;
  /** Swipes on the caller's own deck. Only the legacy share rule uses it. */
  callerSwipeCount: number;
  now: Date;
  /** "Start swiping" on the share screen (?swipe=1). Only turns share into swipe, for the creator. */
  skipShare: boolean;
  /** sessions.deck is set: legacy shared-deck session. */
  sharedDeck: boolean;
  /** The caller has a deck: the shared deck, or their own picks.deck. */
  callerDeckBuilt: boolean;
  /** The caller has a picks row. Ignored for visitors. Never anyone else's picks (preferences R17). */
  callerSubmittedPicks: boolean;
  /** Only non-null once the group is full and everyone has finished round 1. */
  round1Match: boolean | null;
  /** The session has an area and its pool isn't decided (real-places). Absent = false. */
  poolPending?: boolean;
};

export function resolveView(input: ViewInput): View {
  const { session, participants, callerSwipeCount, now, skipShare, sharedDeck, callerDeckBuilt } = input;

  if (!session) return "not_found";
  // Before any participant check: an expired link shows nothing else, even to its participants.
  if (now.getTime() >= session.expiresAt.getTime()) return "expired";

  // A caller is only ever someone in this session's participants (never trusted from elsewhere).
  const caller = participants.find((p) => p.id === input.callerId) ?? null;
  // plan-setup R10: full by count against N; a solo session is full from the start.
  const full = participants.length >= session.groupSize;

  if (!caller) return full ? "full" : "join";

  // R16: the share screen shows only to the creator, only while the group isn't full.
  const shareable = caller.role === "creator" && !full && !skipShare;

  // real-places R13, R14: until the pool is decided nobody swipes, whatever decks exist.
  if (input.poolPending) {
    if (input.callerSubmittedPicks) return "waiting_pool";
    return shareable ? "share" : "picks";
  }

  // Without a deck there is nothing to swipe, so swipe/waiting/results are
  // unreachable; swipe count and finish markers are ignored here.
  if (!callerDeckBuilt) {
    if (input.callerSubmittedPicks) return "waiting_picks";
    return shareable ? "share" : "picks";
  }

  // Round 1 (R7): finished_at is the single source of truth for "finished", for
  // everyone alike, so all agree on what comes next. Only a legacy shared-deck
  // session keeps the share screen once a deck exists (R21).
  if (caller.finishedAt === null) {
    if (sharedDeck && shareable && callerSwipeCount === 0) return "share";
    return "swipe";
  }

  // R8, R13; plan-setup R18, R24: nothing moves past round 1 until the group is
  // full and everyone has finished it. Others' progress is judged by their
  // markers alone; their swipes are never inputs.
  if (!(full && participants.every((p) => p.finishedAt !== null))) return "waiting";

  // Fail closed: a caller that hasn't decided the round-1 outcome gets no results or round 2.
  if (input.round1Match === null) return "waiting";
  if (input.round1Match) return "results";

  // R9, R10; plan-setup R25: no match, so round 2. An empty round 2 is finished as soon as it starts.
  if (caller.round2FinishedAt === null && !caller.round2Empty) return "swipe";
  // R11, R13: results only once everyone has finished round 2.
  return participants.every((p) => p.round2FinishedAt !== null || p.round2Empty) ? "results" : "waiting";
}
