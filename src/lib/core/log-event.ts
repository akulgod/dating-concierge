// The only logger for the preferences feature. Never log error objects, response bodies, prompts or user text (spec R8).
export type LlmFailure = "no_key" | "timeout" | "network" | "rate_limit" | "quota" | "auth"
  | "server_error" | "http_error" | "invalid_response" | "refusal" | "truncated" | "empty";
export type LogEvent = `llm_fallback:${LlmFailure}` | "picks_failed" | "picks_match_failed"
  | "picks_fill_failed" | "deck_build_failed" | "deck_no_active" | "deck_stale_pick_resolved";

export function logEvent(event: LogEvent): void {
  console.warn(`[preferences] ${event}`);
}
