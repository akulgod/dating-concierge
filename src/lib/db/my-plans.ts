import "server-only";
import { snapshotSetup, type SavedPlanRecord } from "@/lib/core/my-plans";
import { PLACE_KINDS, type PlaceKind } from "@/lib/core/places";
import { db } from "./client";

// Saved-plan data access for the account side. Every query is filtered by the holder's user id, and
// errors become one fixed message so no Supabase text (which can quote ids) leaves this file.

const COLUMNS =
  "id, participant_id, saved_at, occasion, time_block, time_start, time_end, plan_day, group_size, match_source, match_ids, match_kinds";

type Row = {
  id: string;
  participant_id: string | null;
  saved_at: string;
  occasion: string | null;
  time_block: string | null;
  time_start: number | null;
  time_end: number | null;
  plan_day: string | null;
  group_size: number;
  match_source: string | null;
  match_ids: string[] | null;
  match_kinds: string[] | null;
};

function toRecord(row: Row): SavedPlanRecord {
  if (row.match_source !== null && row.match_source !== "catalogue" && row.match_source !== "places") {
    throw new Error("my_plans");
  }
  const kinds = row.match_kinds;
  if (kinds !== null && !kinds.every((k) => (PLACE_KINDS as readonly string[]).includes(k))) throw new Error("my_plans");
  return {
    id: row.id,
    participantId: row.participant_id,
    savedAt: new Date(row.saved_at),
    setup: snapshotSetup(row),
    groupSize: row.group_size,
    matchSource: row.match_source,
    matchIds: row.match_ids,
    matchKinds: kinds as PlaceKind[] | null,
  };
}

export async function listSavedPlans(userId: string): Promise<SavedPlanRecord[]> {
  const { data, error } = await db()
    .from("saved_plans")
    .select(COLUMNS)
    .eq("user_id", userId)
    .order("saved_at", { ascending: false });
  if (error) throw new Error("my_plans");
  return (data ?? []).map(toRecord);
}

export async function getSavedPlan(userId: string, planId: string): Promise<SavedPlanRecord | null> {
  const { data, error } = await db()
    .from("saved_plans")
    .select(COLUMNS)
    .eq("user_id", userId)
    .eq("id", planId)
    .maybeSingle();
  if (error) throw new Error("my_plans");
  return data ? toRecord(data) : null;
}

export async function removeSavedPlan(userId: string, planId: string): Promise<{ removed: boolean; live: boolean }> {
  const { data, error } = await db()
    .from("saved_plans")
    .delete()
    .eq("id", planId)
    .eq("user_id", userId)
    .select("participant_id");
  if (error) throw new Error("my_plans");
  return { removed: data.length === 1, live: data[0]?.participant_id != null };
}

export async function redeemPlanSave(
  codeHash: string,
  userId: string,
): Promise<{ result: "saved" | "already" | "invalid"; sessionId: string | null }> {
  const { data, error } = await db().rpc("redeem_plan_save", { p_code_hash: codeHash, p_user: userId });
  if (error) throw new Error("my_plans");
  const r = Array.isArray(data) && data.length === 1 ? data[0] : null;
  if (!r || (r.result !== "saved" && r.result !== "already" && r.result !== "invalid")) throw new Error("my_plans");
  return { result: r.result, sessionId: r.session_id ?? null };
}

export async function beginMatchRequest(userId: string): Promise<boolean> {
  const { data, error } = await db().rpc("begin_plan_match_request", { p_user: userId });
  if (error) throw new Error("my_plans");
  return data === true;
}

export async function beginSeatMove(
  userId: string,
  planId: string,
  codeHash: string,
): Promise<{ result: "ok" | "limited" | "invalid"; sessionId: string | null; code: string | null }> {
  const { data, error } = await db().rpc("begin_seat_move", { p_user: userId, p_plan: planId, p_code_hash: codeHash });
  if (error) throw new Error("my_plans");
  const r = Array.isArray(data) && data.length === 1 ? data[0] : null;
  if (!r || (r.result !== "ok" && r.result !== "limited" && r.result !== "invalid")) throw new Error("my_plans");
  return { result: r.result, sessionId: r.session_id ?? null, code: r.code ?? null };
}
