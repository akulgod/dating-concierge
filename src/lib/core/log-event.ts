// The only logger for the preferences feature. Never log error objects, response bodies, prompts, user text (preferences R8) or the llm-call-log session hash (llm-call-log R7, R18).
export type LlmFailure = "no_key" | "timeout" | "network" | "rate_limit" | "quota" | "auth"
  | "server_error" | "http_error" | "invalid_response" | "refusal" | "truncated" | "empty";
export type LogEvent = `llm_fallback:${LlmFailure}` | "picks_failed" | "picks_match_failed"
  | "picks_fill_failed" | "deck_build_failed" | "deck_no_active" | "deck_stale_pick_resolved"
  | "llm_log_failed";

export function logEvent(event: LogEvent): void {
  console.warn(`[preferences] ${event}`);
}
