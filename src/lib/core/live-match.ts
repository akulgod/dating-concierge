// The caller's saved answer, not the request, decides.
export type SavedAnswer = { liked: boolean; createdAt: Date };

/** True only when both saved answers are likes and the other's like was saved strictly before the caller's. */
export function isLiveMatch(caller: SavedAnswer | null, other: SavedAnswer | null): boolean {
  return (
    caller?.liked === true &&
    other?.liked === true &&
    other.createdAt.getTime() < caller.createdAt.getTime()
  );
}
