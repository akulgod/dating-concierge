import "server-only";
import { after } from "next/server";
import { logEvent } from "@/lib/core/log-event";
import { insertLlmCall } from "@/lib/db/llm-calls";
import { llmCallRecorder } from "@/lib/flows/llm-call-log";
import { rankPlaces, type RankCandidate, type RankPerson } from "./rank";
import { matchInterests, matchPlacesInterests, type LlmCatalogueEntry } from "./interpret";

// Server-only. Never NEXT_PUBLIC_. OPENAI_API_KEY and LLM_CALL_LOG are read only here.
// OPENAI_API_KEY is not set in CI or cloud sessions: everything then uses the fallback (R24).
// LLM_CALL_LOG: logs only when exactly "on" (llm-call-log R9). Not set in CI, cloud sessions or Preview.
function envOptions(sessionId: string) {
  return {
    apiKey: process.env.OPENAI_API_KEY,
    fetch: globalThis.fetch,
    record: llmCallRecorder(process.env.LLM_CALL_LOG, sessionId, {
      schedule: (task: () => Promise<void>) => after(task),
      write: insertLlmCall,
      log: logEvent,
    }),
  };
}

export function matchInterestsWithEnv(
  text: string,
  catalogue: readonly LlmCatalogueEntry[],
  sessionId: string,
): Promise<string[]> {
  return matchInterests(text, catalogue, envOptions(sessionId));
}

export function matchPlacesInterestsWithEnv(
  text: string,
  catalogue: readonly LlmCatalogueEntry[],
  sessionId: string,
): Promise<{ ids: string[]; query: string | null }> {
  return matchPlacesInterests(text, catalogue, envOptions(sessionId));
}

// The ranking call is never logged (real-places D18): no LLM_CALL_LOG, no recorder.
export function rankPlacesWithEnv(
  candidates: readonly RankCandidate[],
  people: readonly [RankPerson, RankPerson],
): Promise<number[] | null> {
  return rankPlaces(candidates, people, { apiKey: process.env.OPENAI_API_KEY, fetch: globalThis.fetch });
}
