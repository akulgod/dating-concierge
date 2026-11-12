import "server-only";
import { db } from "./client";

export type DeckActivity = { id: string; title: string; category: string; emoji: string; blurb: string };

/** First answer for a card wins, so a retried request is a harmless no-op. */
export async function insertSwipe(participantId: string, activityId: string, liked: boolean): Promise<void> {
  const { error } = await db()
    .from("swipes")
    .upsert(
      { participant_id: participantId, activity_id: activityId, liked },
      { onConflict: "participant_id,activity_id", ignoreDuplicates: true },
    );
  if (error) throw error;
}

export async function markFinished(participantId: string): Promise<void> {
  const { error } = await db()
    .from("participants")
    .update({ finished_at: new Date().toISOString() })
    .eq("id", participantId)
    .is("finished_at", null);
  if (error) throw error;
}

/** Activities for these ids, in the order of `ids`. */
export async function getDeckActivities(ids: string[]): Promise<DeckActivity[]> {
  if (ids.length === 0) return [];
  const { data, error } = await db()
    .from("activities")
    .select("id, title, category, emoji, blurb")
    .in("id", ids);
  if (error) throw error;
  const byId = new Map(data.map((a) => [a.id, a]));
  return ids.flatMap((id) => {
    const a = byId.get(id);
    return a ? [a] : [];
  });
}
