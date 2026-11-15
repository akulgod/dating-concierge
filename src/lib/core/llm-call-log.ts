// llm-call-log prototype (spec R2, R9, R16). The session hash is the only
// identifier allowed in a row; never log it or send it to a client (R18).
import { createHash } from "node:crypto";
import type { LlmFailure } from "./log-event";

/** Spec R2 plus "ok". Must equal the DB check list in the llm_calls migration. */
export const LLM_CALL_OUTCOMES = ["ok", "timeout", "network", "rate_limit", "quota", "auth",
  "server_error", "http_error", "invalid_response", "refusal", "truncated", "empty"] as const;
export type LlmCallOutcome = (typeof LLM_CALL_OUTCOMES)[number];

// Compile-time guard: fails tsc if the list drifts from LlmFailure.
type ExpectedOutcome = "ok" | Exclude<LlmFailure, "no_key">;
export type OutcomeListMatches = [LlmCallOutcome] extends [ExpectedOutcome]
  ? ([ExpectedOutcome] extends [LlmCallOutcome] ? true : never)
  : never;
export const outcomeListMatches: OutcomeListMatches = true;

/** What interpretFreeText hands to an injected recorder, once per real attempt. */
export type LlmCallRecord = {
  request: Record<string, unknown>; // the object whose JSON.stringify was the body sent; never headers
  response: string | null;          // raw body text; null when none was received
  latencyMs: number;                // whole ms, >= 0
  model: string;                    // LLM_MODEL.id
  outcome: LlmCallOutcome;
  chosenSlugs: string[] | null;     // ok only, as returned by the model (before resolveModelIds)
};
export type LlmCallRow = LlmCallRecord & { sessionHash: string };

/** R9: logging is on only for the exact string "on". */
export function isLlmCallLogOn(value: string | undefined): boolean {
  return value === "on";
}

/** R16: lowercase hex SHA-256 of the session id's canonical text (lowercased), UTF-8. */
export function sessionIdHash(sessionId: string): string {
  return createHash("sha256").update(sessionId.toLowerCase(), "utf8").digest("hex");
}
