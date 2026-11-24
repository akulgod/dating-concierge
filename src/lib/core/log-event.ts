// The only logger for the preferences and real-places features. Never log error objects, response bodies, prompts, user text (preferences R8), the llm-call-log session hash (llm-call-log R7, R18), or, for real-places, the area, free text, search query, Google bodies, place names, photo names or avatar URLs. Accounts: never log emails, names, passwords, auth user ids, sign-in codes, tokens or Supabase error text (accounts R36). My interests: never log the selection or auth user ids (my-interests R22).
export type LlmFailure = "no_key" | "timeout" | "network" | "rate_limit" | "quota" | "auth"
  | "server_error" | "http_error" | "invalid_response" | "refusal" | "truncated" | "empty";
export type PlacesFailure = "no_key" | "timeout" | "network" | "rate_limit" | "quota" | "auth"
  | "server_error" | "http_error" | "invalid_response";
export type PlacesFallbackReason = PlacesFailure | "too_few" | "stuck";
export type LogEvent = `llm_fallback:${LlmFailure}` | "picks_failed" | "picks_match_failed"
  | "picks_fill_failed" | "deck_build_failed" | "deck_no_active" | "deck_stale_pick_resolved"
  | "llm_log_failed"
  | `places_fallback:${PlacesFallbackReason}` | "area_unresolved" | "area_too_precise" | "area_lookup_failed"
  | "places_details_failed" | "places_photo_failed" | "places_rank_fallback" | "places_build_failed"
  | "session_create_failed" | "area_suggest_failed" | "area_id_lookup_failed"
  | "account_google_failed" | "account_password_failed" | "account_password_limited" | "account_attempts_failed"
  | "account_sign_out_failed" | "account_delete_failed" | "account_check_failed" | "account_password_unreachable"
  | "interests_load_failed" | "interests_save_failed";

export function logEvent(event: LogEvent): void {
  console.warn(`[preferences] ${event}`);
}
