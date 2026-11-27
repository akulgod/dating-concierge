import { isValidCode } from "@/lib/core/code";
import type { GroupKind } from "@/lib/core/group";
import type { LogEvent } from "@/lib/core/log-event";
import { canSave, type SaveStartState } from "@/lib/core/plan-handoff";
import type { View } from "@/lib/core/view";

export type StartSaveDeps = {
  loadView(code: string): Promise<{ view: View; kind: GroupKind; callerId: string | null }>;
  newCode(): { token: string; hash: string };
  beginSave(participantId: string, codeHash: string): Promise<"ok" | "limited">;
  setSaveCookie(token: string): Promise<void>;
  log(e: LogEvent): void;
};

/**
 * Create a one-time save code for the caller's own seat and hand it over in a cookie.
 * The cookie is written only after the code is stored. Never logs the code, token or error.
 */
export async function handleStartSave(deps: StartSaveDeps, code: unknown): Promise<SaveStartState> {
  if (typeof code !== "string" || !isValidCode(code)) return { kind: "not_allowed" };
  try {
    const v = await deps.loadView(code);
    if (!v.callerId || !canSave(v.view, v.kind)) return { kind: "not_allowed" };
    const { token, hash } = deps.newCode();
    if ((await deps.beginSave(v.callerId, hash)) === "limited") return { kind: "limited" };
    await deps.setSaveCookie(token);
    return { kind: "ok" };
  } catch {
    deps.log("my_plans_save_failed");
    return { kind: "failed" };
  }
}
