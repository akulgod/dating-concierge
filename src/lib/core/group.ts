// Pure group-size rules (.claude/features/plan-setup/spec.md, Terms T(N), R17, D3).

/** Share of the group that must like a card for it to match. Must satisfy isValidMatchShare. */
export const MATCH_SHARE = 0.7;
export const MAX_GROUP = 6;

/** A share must be a strict majority so two people can never both be "enough" for different cards. */
export function isValidMatchShare(x: number): boolean {
  return Number.isFinite(x) && x > 0.5 && x <= 1;
}

/** T(N): likes needed for a match among n people. */
export function matchThreshold(n: number, share = MATCH_SHARE): number {
  return Math.ceil(share * n - 1e-9);
}

export type GroupKind = "solo" | "pair" | "group";

export function groupKind(n: number): GroupKind {
  if (n <= 1) return "solo";
  return n === 2 ? "pair" : "group";
}
