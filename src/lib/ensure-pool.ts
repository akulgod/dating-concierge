import "server-only";
import { logEvent } from "@/lib/core/log-event";
import { claimPoolBuild, getPoolBuildInputs, savePoolBuilt, savePoolFallback } from "@/lib/db/pool";
import { buildPool } from "@/lib/flows/build-pool";
import { rankPlacesWithEnv } from "@/lib/llm/server";
import { hasPlacesKey, searchTextWithEnv } from "@/lib/places/server";

/** Build the session's pool if both picks are ready. Never throws or rejects (it runs inside after()). */
export async function ensurePool(sessionId: string): Promise<void> {
  try {
    await buildPool(
      {
        loadInputs: getPoolBuildInputs,
        claim: claimPoolBuild,
        hasKey: hasPlacesKey(),
        search: searchTextWithEnv,
        rank: rankPlacesWithEnv,
        saveBuilt: savePoolBuilt,
        saveFallback: savePoolFallback,
        log: logEvent,
      },
      sessionId,
    );
  } catch {
    try {
      logEvent("places_build_failed");
    } catch {
      // never reject
    }
  }
}
