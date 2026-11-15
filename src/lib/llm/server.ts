import "server-only";
import { after } from "next/server";
import { logEvent } from "@/lib/core/log-event";
import { insertLlmCall } from "@/lib/db/llm-calls";
import { llmCallRecorder } from "@/lib/flows/llm-call-log";
import { matchInterests, type LlmCatalogueEntry } from "./interpret";

// Server-only. Never NEXT_PUBLIC_. OPENAI_API_KEY and LLM_CALL_LOG are read only here.
// OPENAI_API_KEY is not set in CI or cloud sessions: everything then uses the fallback (R24).
// LLM_CALL_LOG: logs only when exactly "on" (llm-call-log R9). Not set in CI, cloud sessions or Preview.
export function matchInterestsWithEnv(
  text: string,
  catalogue: readonly LlmCatalogueEntry[],
  sessionId: string,
): Promise<string[]> {
  return matchInterests(text, catalogue, {
    apiKey: process.env.OPENAI_API_KEY,
    fetch: globalThis.fetch,
    record: llmCallRecorder(process.env.LLM_CALL_LOG, sessionId, {
      schedule: (task) => after(task),
      write: insertLlmCall,
      log: logEvent,
    }),
  });
}
