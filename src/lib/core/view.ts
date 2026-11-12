// resolveView decides what a session link shows to whoever opened it. It is the
// security boundary for /s/[code]: the page renders only the view returned here,
// and loads per-view data only after this has said that view is allowed.
// Spec: R4–R6, R11, R12, R16, R17 (.claude/features/core-loop/spec.md).

export type Role = "creator" | "guest";

export type View =
  | "not_found" // unknown code (R17)
  | "expired" // now >= expires_at (R16)
  | "join" // visitor, guest spot still open (R4)
  | "full" // visitor, both spots taken (R5, R6/AT7)
  | "share" // creator, nobody joined, nothing swiped yet (R2)
  | "swipe" // participant with cards left (R6)
  | "waiting" // caller finished, the other hasn't (or hasn't joined) (R11, R12)
  | "results"; // both finished (R12)

export type ViewParticipant = {
  role: Role;
  finishedAt: Date | null;
};

export type ViewInput = {
  session: { expiresAt: Date } | null;
  /** Everyone in the session (at most one per role). */
  participants: readonly ViewParticipant[];
  /** The participant whose cookie token matched, scoped to this session; null for visitors. */
  caller: ViewParticipant | null;
  /** How many cards the caller has swiped. Ignored for visitors. */
  callerSwipeCount: number;
  deckLength: number;
  now: Date;
};

export function resolveView(input: ViewInput): View {
  const { session, participants, caller, callerSwipeCount, deckLength, now } = input;

  if (!session) return "not_found";
  // Before any participant check: an expired link shows nothing else, even to its participants.
  if (now.getTime() >= session.expiresAt.getTime()) return "expired";

  const guest = participants.find((p) => p.role === "guest") ?? null;

  if (!caller) return guest ? "full" : "join";

  // R10: finished = swiped every card. finished_at is the stored flag; the count
  // covers a crash between the last swipe and setting it, for the caller only.
  const callerFinished = caller.finishedAt !== null || callerSwipeCount >= deckLength;

  if (!callerFinished) {
    if (caller.role === "creator" && !guest && callerSwipeCount === 0) return "share";
    return "swipe";
  }

  const otherRole: Role = caller.role === "creator" ? "guest" : "creator";
  const other = participants.find((p) => p.role === otherRole) ?? null;
  // R12: results only when both have finished. The other person's progress is
  // judged by finished_at alone; their swipes are never loaded for this decision.
  if (!other || other.finishedAt === null) return "waiting";
  return "results";
}
