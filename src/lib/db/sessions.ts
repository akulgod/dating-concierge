import "server-only";
import { storedMixIns } from "@/lib/core/mix-in";
import { CHIP_SETS, type ChipSet } from "@/lib/core/places";
import { OCCASIONS, TIME_BLOCKS, type StoredSetup } from "@/lib/core/setup";
import type { PoolStatus } from "@/lib/core/pool-state";
import type { Role } from "@/lib/core/view";
import type { Database } from "@/lib/database.types";
import { db } from "./client";

// Query functions for /s/[code]. They return narrow rows: token hashes never
// leave this module, and nothing here reads another participant's swipes.

export type SessionRow = {
  id: string;
  code: string;
  deck: string[] | null;
  expiresAt: Date;
  chipSet: ChipSet;
  areaText: string | null;
  poolStatus: PoolStatus | null;
  groupSize: number;
  /** How many unnamed interest sets the session still carries; never the sets. */
  mixInCount: number;
  /** null for a pre-deploy session. */
  setup: StoredSetup | null;
};
export type ParticipantRow = { id: string; role: Role; finishedAt: Date | null; round2FinishedAt: Date | null };

const toDate = (s: string | null) => (s === null ? null : new Date(s));

function toParticipant(row: {
  id: string;
  role: string;
  finished_at: string | null;
  round2_finished_at: string | null;
}): ParticipantRow {
  if (row.role !== "creator" && row.role !== "guest") throw new Error(`unknown role ${row.role}`);
  return {
    id: row.id,
    role: row.role,
    finishedAt: toDate(row.finished_at),
    round2FinishedAt: toDate(row.round2_finished_at),
  };
}

const SESSION_COLUMNS =
  "id, code, deck, expires_at, chip_set, area_text, pool_status, group_size, occasion, time_block, time_start, time_end, plan_day, mix_in";

export async function getSessionByCode(code: string): Promise<SessionRow | null> {
  const { data, error } = await db().from("sessions").select(SESSION_COLUMNS).eq("code", code).maybeSingle();
  if (error) throw error;
  return data ? toSessionRow(data) : null;
}

export async function getSessionById(id: string): Promise<SessionRow | null> {
  const { data, error } = await db().from("sessions").select(SESSION_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? toSessionRow(data) : null;
}

/** The session a participant belongs to; null when there's no such participant. */
export async function getSeatSessionId(participantId: string): Promise<string | null> {
  const { data, error } = await db().from("participants").select("session_id").eq("id", participantId).maybeSingle();
  if (error) throw error;
  return data?.session_id ?? null;
}

function toSessionRow(data: Pick<
    Database["public"]["Tables"]["sessions"]["Row"],
    | "id" | "code" | "deck" | "expires_at" | "chip_set" | "area_text" | "pool_status" | "group_size"
    | "occasion" | "time_block" | "time_start" | "time_end" | "plan_day" | "mix_in"
  >): SessionRow {
  const chipSet = CHIP_SETS.find((c) => c === data.chip_set);
  if (!chipSet) throw new Error("unknown chip_set");
  const poolStatus = data.pool_status;
  if (poolStatus !== null && poolStatus !== "pending" && poolStatus !== "built" && poolStatus !== "fallback") {
    throw new Error("unknown pool_status");
  }
  let setup: StoredSetup | null = null;
  if (data.occasion !== null) {
    const occasion = OCCASIONS.find((o) => o.id === data.occasion);
    if (!occasion) throw new Error("unknown occasion");
    if (data.time_block === null) {
      setup = { occasion: occasion.id, time: null, day: null };
    } else {
      const block =
        data.time_block === "custom" ? "custom" : TIME_BLOCKS.find((b) => b.id === data.time_block)?.id;
      if (!block) throw new Error("unknown time_block");
      // The all-or-none check guarantees start and end are set with the block.
      setup = { occasion: occasion.id, time: { block, start: data.time_start!, end: data.time_end! }, day: data.plan_day };
    }
  }
  return {
    id: data.id,
    code: data.code,
    deck: data.deck,
    expiresAt: new Date(data.expires_at),
    chipSet,
    areaText: data.area_text,
    poolStatus,
    groupSize: data.group_size,
    mixInCount: storedMixIns(data.mix_in).length,
    setup,
  };
}

/**
 * Everyone in the session in join order (creator first, then by created_at,
 * then id), plus which of them (if any) holds this token. One query: token
 * hashes are compared here and never leave this module.
 */
export async function getParticipantsAndCaller(
  sessionId: string,
  tokenHash: string | null,
): Promise<{ participants: ParticipantRow[]; caller: ParticipantRow | null }> {
  const { data, error } = await db()
    .from("participants")
    .select("id, role, finished_at, round2_finished_at, token_hash, created_at")
    .eq("session_id", sessionId);
  if (error) throw error;
  const rows = [...data].sort(
    (a, b) =>
      Number(b.role === "creator") - Number(a.role === "creator") ||
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime() ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const participants = rows.map(toParticipant);
  const index = tokenHash === null ? -1 : rows.findIndex((row) => row.token_hash === tokenHash);
  return { participants, caller: index === -1 ? null : participants[index] };
}

/**
 * Whether this token hash was replaced by a seat move in this session. The hash
 * never leaves this module except as this boolean.
 */
export async function isMovedToken(sessionId: string, tokenHash: string): Promise<boolean> {
  const { data, error } = await db()
    .from("moved_tokens")
    .select("session_id")
    .eq("session_id", sessionId)
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (error) throw error;
  return data !== null;
}

/** Activity ids this participant has swiped. Only ever called for the caller. */
export async function getSwipedActivityIds(participantId: string): Promise<string[]> {
  const { data, error } = await db()
    .from("swipes")
    .select("activity_id")
    .eq("participant_id", participantId);
  if (error) throw error;
  return data.map((row) => row.activity_id);
}

/**
 * Claim a guest spot. 'taken' when the capacity trigger says the session is
 * full, i.e. someone else joined first (a race).
 */
export async function insertGuest(sessionId: string, tokenHash: string): Promise<"ok" | "taken"> {
  const { error } = await db()
    .from("participants")
    .insert({ session_id: sessionId, role: "guest", token_hash: tokenHash });
  if (!error) return "ok";
  // Only the capacity trigger means "someone joined first";
  // any other violation (e.g. token_hash) is a real error.
  if (error.code === "23514" && error.message === "session_full") return "taken";
  throw error;
}
