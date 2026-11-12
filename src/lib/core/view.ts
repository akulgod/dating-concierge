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
  /** How many deck cards the caller has swiped. Ignored for visitors. */
  callerSwipeCount: number;
  now: Date;
  /** "Start swiping" on the share screen (?swipe=1). Only turns share into swipe, for the creator. */
  skipShare: boolean;
};

export function resolveView(input: ViewInput): View {
  const { session, participants, caller, callerSwipeCount, now, skipShare } = input;

  if (!session) return "not_found";
  // Before any participant check: an expired link shows nothing else, even to its participants.
  if (now.getTime() >= session.expiresAt.getTime()) return "expired";

  const guest = participants.find((p) => p.role === "guest") ?? null;

  if (!caller) return guest ? "full" : "join";

  // R10: finished_at is the single source of truth for "finished", for both
  // people alike, so the two always agree on waiting vs results. recordSwipe
  // (T06) sets it when the last deck card is swiped.
  if (caller.finishedAt === null) {
    if (caller.role === "creator" && !guest && callerSwipeCount === 0 && !skipShare) {
      return "share";
    }
    return "swipe";
  }

  const otherRole: Role = caller.role === "creator" ? "guest" : "creator";
  const other = participants.find((p) => p.role === otherRole) ?? null;
  // R12: results only when both have finished. The other person's progress is
  // judged by finished_at alone; their swipes are never loaded for this decision.
  if (!other || other.finishedAt === null) return "waiting";
  return "results";
}
