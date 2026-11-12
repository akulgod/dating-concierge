import "server-only";
import type { Role } from "@/lib/core/view";
import { db } from "./client";

// Query functions for /s/[code]. They return narrow rows: token hashes never
// leave this module, and nothing here reads another participant's swipes.

export type SessionRow = { id: string; code: string; deck: string[]; expiresAt: Date };
export type ParticipantRow = { id: string; role: Role; finishedAt: Date | null };

const toDate = (s: string | null) => (s === null ? null : new Date(s));

function toParticipant(row: { id: string; role: string; finished_at: string | null }): ParticipantRow {
  if (row.role !== "creator" && row.role !== "guest") throw new Error(`unknown role ${row.role}`);
  return { id: row.id, role: row.role, finishedAt: toDate(row.finished_at) };
}

export async function getSessionByCode(code: string): Promise<SessionRow | null> {
  const { data, error } = await db()
    .from("sessions")
    .select("id, code, deck, expires_at")
    .eq("code", code)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { id: data.id, code: data.code, deck: data.deck, expiresAt: new Date(data.expires_at) };
}

export async function getParticipants(sessionId: string): Promise<ParticipantRow[]> {
  const { data, error } = await db()
    .from("participants")
    .select("id, role, finished_at")
    .eq("session_id", sessionId);
  if (error) throw error;
  return data.map(toParticipant);
}

/** The participant holding this token in this session, or null. */
export async function getParticipantByTokenHash(
  sessionId: string,
  tokenHash: string,
): Promise<ParticipantRow | null> {
  const { data, error } = await db()
    .from("participants")
    .select("id, role, finished_at")
    .eq("session_id", sessionId)
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (error) throw error;
  return data ? toParticipant(data) : null;
}

/** Number of cards this participant has swiped. Only ever called for the caller. */
export async function countSwipes(participantId: string): Promise<number> {
  const { count, error } = await db()
    .from("swipes")
    .select("*", { count: "exact", head: true })
    .eq("participant_id", participantId);
  if (error) throw error;
  return count ?? 0;
}

/**
 * Claim the guest spot. 'taken' when unique(session_id, role) rejects it, i.e.
 * someone else joined first (R5 race).
 */
export async function insertGuest(sessionId: string, tokenHash: string): Promise<"ok" | "taken"> {
  const { error } = await db()
    .from("participants")
    .insert({ session_id: sessionId, role: "guest", token_hash: tokenHash });
  if (!error) return "ok";
  if (error.code === "23505") return "taken";
  throw error;
}
