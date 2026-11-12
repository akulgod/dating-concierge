import "server-only";
import { db } from "./client";

// Writes for createSession (src/app/actions.ts). Kept apart from sessions.ts
// (reads for /s/[code]) so tasks don't collide.

export async function listActivitiesForDeck(): Promise<{ id: string; position: number; active: boolean }[]> {
  const { data, error } = await db().from("activities").select("id, position, active");
  if (error) throw error;
  return data;
}

/** 'code_taken' only when the unique code collided; any other error throws. */
export async function insertSession(code: string, deck: string[]): Promise<{ id: string } | "code_taken"> {
  const { data, error } = await db().from("sessions").insert({ code, deck }).select("id").single();
  if (!error) return { id: data.id };
  if (error.code === "23505" && error.message.includes("sessions_code_key")) return "code_taken";
  throw error;
}

export async function insertCreator(sessionId: string, tokenHash: string): Promise<void> {
  const { error } = await db()
    .from("participants")
    .insert({ session_id: sessionId, role: "creator", token_hash: tokenHash });
  if (error) throw error;
}

/** Best-effort cleanup when insertCreator failed; never throws. */
export async function deleteSession(sessionId: string): Promise<void> {
  const { error } = await db().from("sessions").delete().eq("id", sessionId);
  if (error) console.error("deleteSession cleanup failed", error);
}
