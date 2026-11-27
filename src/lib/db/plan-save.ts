import "server-only";
import { db } from "./client";

/** Stores a save code's hash for this seat; "limited" once the seat has used its hourly taps. */
export async function beginPlanSave(participantId: string, codeHash: string): Promise<"ok" | "limited"> {
  const { data, error } = await db().rpc("begin_plan_save", {
    p_participant: participantId,
    p_code_hash: codeHash,
  });
  if (error || (data !== "ok" && data !== "limited")) throw new Error("plan_save");
  return data;
}
