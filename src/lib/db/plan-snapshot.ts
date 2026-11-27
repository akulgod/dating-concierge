import "server-only";
import type { SnapshotMatches } from "@/lib/flows/plan-seat";
import { db } from "./client";

/** True while some saved seat of this session still waits for its final matches. */
export async function snapshotPending(sessionId: string): Promise<boolean> {
  const { data, error } = await db().rpc("plan_snapshot_pending", { p_session: sessionId });
  if (error) throw new Error("plan_snapshot");
  return data === true;
}

export async function recordPlanMatches(sessionId: string, m: SnapshotMatches): Promise<void> {
  const { error } = await db().rpc("record_plan_matches", {
    p_session: sessionId,
    p_source: m.source,
    p_ids: m.ids,
    p_kinds: m.source === "places" ? m.kinds : (null as unknown as string[]),
  });
  if (error) throw new Error("plan_snapshot");
}
