import "server-only";
import type { Json } from "@/lib/database.types";
import type { LlmCallRow } from "@/lib/core/llm-call-log";
import { db } from "./client";

/**
 * Insert one llm_calls row. Insert only: the app never reads this table.
 * Never logs. Throws only a fixed Error, never the PostgrestError (its details quote the row).
 */
export async function insertLlmCall(row: LlmCallRow, signal: AbortSignal): Promise<void> {
  try {
    const { error } = await db()
      .from("llm_calls")
      .insert({
        model: row.model,
        outcome: row.outcome,
        latency_ms: row.latencyMs,
        session_hash: row.sessionHash,
        request: row.request as NonNullable<Json>,
        response: row.response,
        chosen_slugs: row.chosenSlugs,
      })
      .abortSignal(signal);
    if (error) throw new Error("llm_calls insert failed");
  } catch {
    throw new Error("llm_calls insert failed");
  }
}
