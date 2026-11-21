import {
  AREA_TEXT_HEADER_MAX,
  filterPredictions,
  suggestableText,
  type RawPrediction,
  type SuggestReply,
} from "@/lib/core/area-suggest";
import type { LogEvent, PlacesFailure } from "@/lib/core/log-event";

// Area suggestions for the create form. Stateless: no cache, no counters. The typed text
// is sent only to the injected autocomplete, never logged or stored.

type Result = { ok: true; value: RawPrediction[] } | { ok: false; reason: PlacesFailure };
export type AreaSuggestDeps = {
  autocomplete(text: string): Promise<Result>;
  log(e: LogEvent): void;
};

const EMPTY = (): SuggestReply => ({ suggestions: [] });

export async function handleAreaSuggest(deps: AreaSuggestDeps, header: string | null): Promise<SuggestReply> {
  if (header === null || header.length > AREA_TEXT_HEADER_MAX) return EMPTY();
  let decoded: string;
  try {
    decoded = decodeURIComponent(header);
  } catch {
    return EMPTY();
  }
  const t = suggestableText(decoded);
  if (t === null) return EMPTY();

  let r: Result;
  try {
    r = await deps.autocomplete(t);
  } catch {
    r = { ok: false, reason: "invalid_response" };
  }
  if (!r.ok) {
    deps.log(r.reason === "no_key" ? "places_fallback:no_key" : "area_suggest_failed");
    return { suggestions: [], unavailable: true };
  }
  return { suggestions: filterPredictions(r.value) };
}
