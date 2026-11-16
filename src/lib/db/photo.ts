import "server-only";
import { db } from "./client";

// Reads for the photo endpoint's gate (T14). Narrow rows, fixed errors only (R33):
// the token hash is compared in the query and never returned.

export async function getPhotoSession(
  code: string,
): Promise<{ id: string; expiresAt: Date; poolStatus: string | null } | null> {
  const { data, error } = await db()
    .from("sessions")
    .select("id, expires_at, pool_status")
    .eq("code", code)
    .maybeSingle();
  if (error) throw new Error("getPhotoSession failed");
  if (!data) return null;
  return { id: data.id, expiresAt: new Date(data.expires_at), poolStatus: data.pool_status };
}

export async function isSessionParticipant(sessionId: string, tokenHash: string | null): Promise<boolean> {
  if (tokenHash === null) return false;
  const { data, error } = await db()
    .from("participants")
    .select("id")
    .eq("session_id", sessionId)
    .eq("token_hash", tokenHash)
    .limit(1);
  if (error) throw new Error("isSessionParticipant failed");
  return data.length > 0;
}

export async function getPoolCardPlace(sessionId: string, cardId: string): Promise<{ placeId: string } | null> {
  const { data, error } = await db()
    .from("pool_cards")
    .select("place_id")
    .eq("session_id", sessionId)
    .eq("id", cardId)
    .maybeSingle();
  if (error) throw new Error("getPoolCardPlace failed");
  return data ? { placeId: data.place_id } : null;
}
