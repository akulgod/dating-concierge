import "server-only";
import { matchInterests, type LlmCatalogueEntry } from "./interpret";

// Server-only. Never NEXT_PUBLIC_. Not set in CI or cloud sessions: everything then uses the fallback (R24).
export function matchInterestsWithEnv(
  text: string,
  catalogue: readonly LlmCatalogueEntry[],
): Promise<string[]> {
  return matchInterests(text, catalogue, {
    apiKey: process.env.OPENAI_API_KEY,
    fetch: globalThis.fetch,
  });
}
