// Pure rules about a session's place pool.

export const POOL_STUCK_MS = 20_000;
export type PoolStatus = "pending" | "built" | "fallback";

/** All N picks are in and the latest one is at least 20 s old. */
export function isPoolStuck(submittedAt: readonly Date[], groupSize: number, now: Date): boolean {
  if (submittedAt.length < 1 || submittedAt.length !== groupSize) return false;
  const latest = Math.max(...submittedAt.map((d) => d.getTime()));
  return now.getTime() - latest >= POOL_STUCK_MS;
}

/** The area is shown only while pending or built; never after a fallback or without an area. */
export function visibleArea(areaText: string | null, poolStatus: PoolStatus | null): string | null {
  if (areaText === null) return null;
  return poolStatus === "pending" || poolStatus === "built" ? areaText : null;
}
