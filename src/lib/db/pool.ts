import "server-only";
import { PLACE_KINDS, type PlaceKind } from "@/lib/core/places";
import type { PoolCardRef } from "@/lib/core/place-view";
import type { PoolCardInsert } from "@/lib/core/pool";
import { toPoolCardRows, type PoolBuildInputs, type PoolPerson } from "@/lib/flows/build-pool";
import { db } from "./client";

// Rows hold the picks' free text, so every function throws only a fixed Error, never the PostgrestError.

export async function getPoolBuildInputs(sessionId: string): Promise<PoolBuildInputs | null> {
  const s = await db()
    .from("sessions")
    .select("pool_status, area_south, area_west, area_north, area_east")
    .eq("id", sessionId)
    .maybeSingle();
  if (s.error) throw new Error("getPoolBuildInputs failed");
  const row = s.data;
  if (
    !row || row.pool_status !== "pending" ||
    row.area_south === null || row.area_west === null || row.area_north === null || row.area_east === null
  ) return null;

  const p = await db().from("participants").select("id, role").eq("session_id", sessionId);
  if (p.error) throw new Error("getPoolBuildInputs failed");
  const creatorP = p.data.find((x) => x.role === "creator");
  const guestP = p.data.find((x) => x.role === "guest");
  if (!creatorP || !guestP) return null;

  const k = await db()
    .from("picks")
    .select("participant_id, categories, free_text, place_query, matched_ids")
    .in("participant_id", [creatorP.id, guestP.id]);
  if (k.error) throw new Error("getPoolBuildInputs failed");
  const person = (role: "creator" | "guest", participantId: string): PoolPerson | null => {
    const pick = k.data.find((x) => x.participant_id === participantId);
    if (!pick || pick.matched_ids === null) return null;
    return { role, chips: pick.categories, freeText: pick.free_text, query: pick.place_query };
  };
  const creator = person("creator", creatorP.id);
  const guest = person("guest", guestP.id);
  if (!creator || !guest) return null;
  return {
    bounds: { south: row.area_south, west: row.area_west, north: row.area_north, east: row.area_east },
    creator,
    guest,
  };
}

export async function claimPoolBuild(sessionId: string): Promise<boolean> {
  const { data, error } = await db()
    .from("sessions")
    .update({ pool_claimed_at: new Date().toISOString() })
    .eq("id", sessionId)
    .eq("pool_status", "pending")
    .is("pool_claimed_at", null)
    .select("id");
  if (error) throw new Error("claimPoolBuild failed");
  return data.length === 1;
}

export async function savePoolBuilt(sessionId: string, cards: readonly PoolCardInsert[]): Promise<boolean> {
  const { data, error } = await db().rpc("decide_pool_built", {
    p_session_id: sessionId,
    p_cards: toPoolCardRows(cards),
  });
  if (error) throw new Error("savePoolBuilt failed");
  return data === true;
}

export async function savePoolFallback(sessionId: string): Promise<boolean> {
  const { data, error } = await db().rpc("decide_pool_fallback", { p_session_id: sessionId });
  if (error) throw new Error("savePoolFallback failed");
  return data === true;
}

export async function getPoolCardIds(sessionId: string): Promise<string[]> {
  const { data, error } = await db()
    .from("pool_cards")
    .select("id")
    .eq("session_id", sessionId)
    .order("position", { ascending: true });
  if (error) throw new Error("getPoolCardIds failed");
  return data.map((r) => r.id);
}

export async function getPoolCards(sessionId: string, ids: readonly string[]): Promise<PoolCardRef[]> {
  if (ids.length === 0) return [];
  const { data, error } = await db()
    .from("pool_cards")
    .select("id, place_id, kind")
    .eq("session_id", sessionId)
    .in("id", [...ids]);
  if (error) throw new Error("getPoolCards failed");
  const byId = new Map(data.map((r) => [r.id, r]));
  const out: PoolCardRef[] = [];
  for (const id of ids) {
    const r = byId.get(id);
    if (!r) continue;
    if (!(PLACE_KINDS as readonly string[]).includes(r.kind)) throw new Error("getPoolCards failed");
    out.push({ id: r.id, placeId: r.place_id, kind: r.kind as PlaceKind });
  }
  return out;
}
