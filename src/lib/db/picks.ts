import "server-only";
import type { ParticipantPick } from "@/lib/flows/build-participant-deck";
import { storedMixIns } from "@/lib/core/mix-in";
import { db } from "./client";

/** First submission wins: insert ... on conflict do nothing. matched_ids = null while the text step runs (pending), [] when there is no text. */
export async function claimPicks(
  participantId: string,
  categories: string[],
  pending: boolean,
): Promise<"claimed" | "exists"> {
  const { data, error } = await db()
    .from("picks")
    .upsert(
      { participant_id: participantId, categories, matched_ids: pending ? null : [] },
      { onConflict: "participant_id", ignoreDuplicates: true },
    )
    .select("participant_id");
  if (error) throw new Error("claimPicks failed");
  return data.length === 1 ? "claimed" : "exists";
}

/** Finish the free-text step. The call carries free text, so a failure throws a fixed error, never the PostgrestError. */
export async function fillPick(
  participantId: string,
  f: { matchedIds: string[]; freeText: string | null; query: string | null },
): Promise<void> {
  const { error } = await db().rpc("fill_pick", {
    p_participant_id: participantId,
    p_matched_ids: f.matchedIds,
    // The generated types mark nullable text args as string; the function accepts null.
    p_free_text: f.freeText as string,
    p_place_query: f.query as string,
  });
  if (error) throw new Error("fillPick failed");
}

export async function resolveStalePick(participantId: string): Promise<void> {
  const { error } = await db()
    .from("picks")
    .update({ matched_ids: [] })
    .eq("participant_id", participantId)
    .is("matched_ids", null);
  if (error) throw error;
}

/** Present key = submitted picks; value = their deck or null while not built. */
export async function getPickDecks(participantIds: string[]): Promise<Map<string, string[] | null>> {
  if (participantIds.length === 0) return new Map();
  const { data, error } = await db().from("picks").select("participant_id, deck").in("participant_id", participantIds);
  if (error) throw error;
  return new Map(data.map((row) => [row.participant_id, row.deck]));
}

/** When each of these participants submitted picks (stuck-pool check); no other pick data. */
export async function getPickSubmittedAt(participantIds: string[]): Promise<Date[]> {
  if (participantIds.length === 0) return [];
  const { data, error } = await db().from("picks").select("created_at").in("participant_id", participantIds);
  if (error) throw error;
  return data.map((row) => new Date(row.created_at));
}

/** Only buildParticipantDeck may call this; its output must never reach a component. */
export async function getPickForBuild(participantId: string): Promise<ParticipantPick | null> {
  const { data, error } = await db()
    .from("picks")
    .select("categories, matched_ids, created_at, deck")
    .eq("participant_id", participantId)
    .maybeSingle();
  if (error) throw new Error("getPickForBuild failed");
  if (!data) return null;
  const { data: part, error: partErr } = await db().from("participants").select("session_id").eq("id", participantId).maybeSingle();
  if (partErr) throw new Error("getPickForBuild failed");
  let mixIn: unknown = null;
  if (part) {
    const { data: row, error: sessErr } = await db().from("sessions").select("mix_in").eq("id", part.session_id).maybeSingle();
    if (sessErr) throw new Error("getPickForBuild failed");
    mixIn = row?.mix_in ?? null;
  }
  return {
    categories: data.categories,
    matchedIds: data.matched_ids,
    createdAt: new Date(data.created_at),
    deck: data.deck,
    mixIns: storedMixIns(mixIn),
  };
}

export async function setParticipantDeckIfUnset(participantId: string, deck: string[]): Promise<"set" | "already_set"> {
  const { data, error } = await db().rpc("set_participant_deck", { p_participant_id: participantId, p_deck: deck });
  if (error) throw new Error("setParticipantDeckIfUnset failed");
  return data === true ? "set" : "already_set";
}
