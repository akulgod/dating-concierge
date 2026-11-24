import "server-only";
import type { SavedAnswer } from "@/lib/core/live-match";
import { db } from "./client";

export type DeckActivity = { id: string; title: string; category: string; emoji: string; blurb: string };
export type ResultActivity = DeckActivity & { slug: string };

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

export async function markFinished(participantId: string, round: 1 | 2): Promise<void> {
  const now = new Date().toISOString();
  const q =
    round === 1
      ? db().from("participants").update({ finished_at: now }).eq("id", participantId).is("finished_at", null)
      : db()
          .from("participants")
          .update({ round2_finished_at: now })
          .eq("id", participantId)
          .is("round2_finished_at", null)
          .not("finished_at", "is", null);
  const { error } = await q;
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

/** Activities for these ids in catalogue order (A1). Retired activities are included. */
export async function getActivitiesInCatalogueOrder(ids: string[]): Promise<ResultActivity[]> {
  if (ids.length === 0) return [];
  const { data, error } = await db()
    .from("activities")
    .select("id, slug, title, category, emoji, blurb")
    .in("id", ids)
    .order("position");
  if (error) throw error;
  return data;
}

/** Saved answers on one card for the given participants (the caller and the other person of the same session). Only for the live-match check. */
export async function getSavedAnswers(
  activityId: string,
  participantIds: string[],
): Promise<Map<string, SavedAnswer>> {
  const { data, error } = await db()
    .from("swipes")
    .select("participant_id, liked, created_at")
    .eq("activity_id", activityId)
    .in("participant_id", participantIds);
  if (error) throw error;
  return new Map(
    data.map((r) => [r.participant_id, { liked: r.liked, createdAt: new Date(r.created_at) }]),
  );
}
