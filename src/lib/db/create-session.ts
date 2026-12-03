import "server-only";
import type { AreaToStore, StoredArea } from "@/lib/flows/create-session";
import type { PlacesChipId } from "@/lib/core/places";
import type { SetupAnswers } from "@/lib/core/setup";
import { db } from "./client";

// Writes for createSession (src/app/actions.ts). Kept apart from sessions.ts
// (reads for /s/[code]) so tasks don't collide.

/** 'code_taken' only when the unique code collided; any other error throws a fixed error. */
export async function insertSession(row: {
  code: string;
  area: AreaToStore | null;
  setup: SetupAnswers;
  mixIns: PlacesChipId[][] | null;
}): Promise<{ id: string } | "code_taken"> {
  const { code, area, setup, mixIns } = row;
  const insert = {
    code,
    chip_set: "places",
    occasion: setup.occasion,
    group_size: setup.groupSize,
    ...(setup.time
      ? { time_block: setup.time.block, time_start: setup.time.start, time_end: setup.time.end, plan_day: setup.day }
      : {}),
    ...(area
      ? {
        area_text: area.text,
        area_place_id: area.placeId,
        area_south: area.bounds.south,
        area_west: area.bounds.west,
        area_north: area.bounds.north,
        area_east: area.bounds.east,
        area_bounds_at: area.boundsAt.toISOString(),
        pool_status: "pending",
      }
      : {}),
    ...(mixIns ? { mix_in: mixIns } : {}),
  };
  const { data, error } = await db().from("sessions").insert(insert).select("id").single();
  if (!error) return { id: data.id };
  if (error.code === "23505" && error.message.includes("sessions_code_key")) return "code_taken";
  throw new Error("insertSession failed");
}

export async function getAreaForCopy(sessionId: string): Promise<StoredArea | null> {
  const { data, error } = await db()
    .from("sessions")
    .select("area_text, area_place_id, area_south, area_west, area_north, area_east, area_bounds_at")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw new Error("getAreaForCopy failed");
  if (!data || !data.area_text || !data.area_place_id) return null;
  const { area_south: south, area_west: west, area_north: north, area_east: east } = data;
  const hasBounds =
    south !== null && west !== null && north !== null && east !== null && data.area_bounds_at !== null;
  return {
    text: data.area_text,
    placeId: data.area_place_id,
    bounds: hasBounds ? { south, west, north, east } : null,
    boundsAt: hasBounds ? new Date(data.area_bounds_at!) : null,
  };
}

export async function insertCreator(sessionId: string, tokenHash: string): Promise<void> {
  const { error } = await db()
    .from("participants")
    .insert({ session_id: sessionId, role: "creator", token_hash: tokenHash });
  if (error) throw new Error("insertCreator failed");
}

/** Best-effort cleanup when insertCreator failed; never throws. */
export async function deleteSession(sessionId: string): Promise<void> {
  await db().from("sessions").delete().eq("id", sessionId);
}
