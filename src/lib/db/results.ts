import "server-only";
import { db } from "./client";

/**
 * Liked activity ids per participant. Per-person data: call it only where its
 * output goes straight into computeResults, never into a component.
 */
export async function getLikedIds(participantIds: string[]): Promise<Map<string, string[]>> {
  const liked = new Map<string, string[]>();
  if (participantIds.length === 0) return liked;
  const { data, error } = await db()
    .from("swipes")
    .select("participant_id, activity_id")
    .eq("liked", true)
    .in("participant_id", participantIds);
  if (error) throw error;
  for (const row of data) {
    const list = liked.get(row.participant_id);
    if (list) list.push(row.activity_id);
    else liked.set(row.participant_id, [row.activity_id]);
  }
  return liked;
}
