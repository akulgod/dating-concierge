// llm-call-log prototype, best effort (spec R6, R7). A failed or slow write must never affect the
// user. The session hash must never reach a log, error or return value (R18). Keep this file free
// of server-only, db and next/server imports: dependencies are injected.
import type { LogEvent } from "@/lib/core/log-event";
import {
  isLlmCallLogOn,
  sessionIdHash,
  type LlmCallRecord,
  type LlmCallRow,
} from "@/lib/core/llm-call-log";

export const LLM_LOG_WRITE_TIMEOUT_MS = 5000;

export type LlmCallLogDeps = {
  schedule(task: () => Promise<void>): void; // production: after() from next/server
  write(row: LlmCallRow, signal: AbortSignal): Promise<void>; // production: insertLlmCall
  log(event: LogEvent): void; // production: logEvent
};

/** undefined unless isLlmCallLogOn(switchValue): then nothing is computed and no dep is touched (R9). */
export function llmCallRecorder(
  switchValue: string | undefined,
  sessionId: string,
  deps: LlmCallLogDeps,
): ((call: LlmCallRecord) => void) | undefined {
  if (!isLlmCallLogOn(switchValue)) return undefined;
  const sessionHash = sessionIdHash(sessionId);
  return (call) => {
    try {
      deps.schedule(() => writeOnce({ ...call, sessionHash }, deps));
    } catch {
      deps.log("llm_log_failed");
    }
  };
}

// Never rejects: Next logs rejected after() callbacks, and a Postgres constraint error can quote the
// whole failing row. The error object is never read.
async function writeOnce(row: LlmCallRow, deps: LlmCallLogDeps): Promise<void> {
  let failed = false;
  try {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutP = new Promise<"timeout">((resolve) => {
      timer = setTimeout(() => resolve("timeout"), LLM_LOG_WRITE_TIMEOUT_MS);
    });
    let writeP: Promise<"ok" | "failed">;
    try {
      writeP = deps.write(row, controller.signal).then(
        () => "ok" as const,
        () => "failed" as const,
      );
    } catch {
      writeP = Promise.resolve("failed");
    }
    const outcome = await Promise.race([writeP, timeoutP]);
    clearTimeout(timer);
    if (outcome === "timeout") controller.abort();
    
    failed = outcome !== "ok";
  } catch {
    failed = true;
  }
  if (failed) {
    try {
      deps.log("llm_log_failed");
    } catch {
      // nothing more to do
    }
  }
}
