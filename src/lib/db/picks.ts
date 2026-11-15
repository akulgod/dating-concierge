import "server-only";
import type { StoredPick } from "@/lib/flows/ensure-deck";
import type { ParticipantPick } from "@/lib/flows/build-participant-deck";
import { db } from "./client";

/** Ids (of the given participants) that have a picks row. Ids only: never categories or matches. */
export async function getSubmittedParticipantIds(participantIds: string[]): Promise<Set<string>> {
  if (participantIds.length === 0) return new Set();
  const { data, error } = await db().from("picks").select("participant_id").in("participant_id", participantIds);
  if (error) throw error;
  return new Set(data.map((row) => row.participant_id));
}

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
  if (error) throw error;
  return data.length === 1 ? "claimed" : "exists";
}

export async function fillMatchedIds(participantId: string, matchedIds: string[]): Promise<void> {
  const { error } = await db()
    .from("picks")
    .update({ matched_ids: matchedIds })
    .eq("participant_id", participantId)
    .is("matched_ids", null);
  if (error) throw error;
}

/** Per-person picks. Only ensureDeck may call this; its output must never reach a component. */
export async function getPicksForBuild(participantIds: string[]): Promise<StoredPick[]> {
  if (participantIds.length === 0) return [];
  const { data, error } = await db()
    .from("picks")
    .select("participant_id, categories, matched_ids, created_at")
    .in("participant_id", participantIds);
  if (error) throw error;
  return data.map((row) => ({
    participantId: row.participant_id,
    categories: row.categories,
    matchedIds: row.matched_ids,
    createdAt: new Date(row.created_at),
  }));
}

export async function resolveStalePick(participantId: string): Promise<void> {
  const { error } = await db()
    .from("picks")
    .update({ matched_ids: [] })
    .eq("participant_id", participantId)
    .is("matched_ids", null);
  if (error) throw error;
}

export async function getSessionDeck(sessionId: string): Promise<string[] | null> {
  const { data, error } = await db().from("sessions").select("deck").eq("id", sessionId).maybeSingle();
  if (error) throw error;
  return data?.deck ?? null;
}

export async function setDeckIfUnset(sessionId: string, deck: string[]): Promise<"set" | "already_set"> {
  const { data, error } = await db()
    .from("sessions")
    .update({ deck })
    .eq("id", sessionId)
    .is("deck", null)
    .select("id");
  if (error) throw error;
  return data.length === 1 ? "set" : "already_set";
}

/** Present key = submitted picks; value = their deck or null while not built. */
export async function getPickDecks(participantIds: string[]): Promise<Map<string, string[] | null>> {
  if (participantIds.length === 0) return new Map();
  const { data, error } = await db().from("picks").select("participant_id, deck").in("participant_id", participantIds);
  if (error) throw error;
  return new Map(data.map((row) => [row.participant_id, row.deck]));
}

/** Only buildParticipantDeck may call this; its output must never reach a component. */
export async function getPickForBuild(participantId: string): Promise<ParticipantPick | null> {
  const { data, error } = await db()
    .from("picks")
    .select("categories, matched_ids, created_at, deck")
    .eq("participant_id", participantId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    categories: data.categories,
    matchedIds: data.matched_ids,
    createdAt: new Date(data.created_at),
    deck: data.deck,
  };
}

export async function setParticipantDeckIfUnset(participantId: string, deck: string[]): Promise<"set" | "already_set"> {
  const { data, error } = await db()
    .from("picks")
    .update({ deck })
    .eq("participant_id", participantId)
    .is("deck", null)
    .select("participant_id");
  if (error) throw error;
  return data.length === 1 ? "set" : "already_set";
}
