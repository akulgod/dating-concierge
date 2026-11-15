// Rule for live-match spec R1-R3. The caller's saved answer, not the request, decides (R2).
export type SavedAnswer = { liked: boolean; createdAt: Date };

/** live-match R1–R3: true only when both saved answers are likes and the other's like was saved strictly before the caller's. */
export function isLiveMatch(caller: SavedAnswer | null, other: SavedAnswer | null): boolean {
  return (
    caller?.liked === true &&
    other?.liked === true &&
    other.createdAt.getTime() < caller.createdAt.getTime()
  );
}
