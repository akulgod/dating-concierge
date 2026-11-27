"use server";

import { logEvent } from "@/lib/core/log-event";
import type { SaveStartState } from "@/lib/core/plan-handoff";
import { generateToken, hashToken } from "@/lib/core/token";
import { beginPlanSave } from "@/lib/db/plan-save";
import { handleStartSave } from "@/lib/flows/plan-save";
import { setSaveCookie } from "@/lib/plan-handoff";
import { loadSessionView } from "@/lib/session-view";

export async function startSave(code: string, _prev: SaveStartState, _fd: FormData): Promise<SaveStartState> {
  return handleStartSave(
    {
      loadView: async (c) => {
        const s = await loadSessionView(c, { skipShare: false });
        return s.view === "not_found"
          ? { view: "not_found", kind: "pair", callerId: null }
          : { view: s.view, kind: s.kind, callerId: s.caller?.id ?? null };
      },
      newCode: () => {
        const token = generateToken();
        return { token, hash: hashToken(token) };
      },
      beginSave: beginPlanSave,
      setSaveCookie,
      log: logEvent,
    },
    code,
  );
}
