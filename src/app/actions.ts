"use server";

import { redirect } from "next/navigation";
import { generateCode } from "@/lib/core/code";
import { MIX_IN_FIELD } from "@/lib/core/mix-in";
import { logEvent } from "@/lib/core/log-event";
import {
  deleteSession,
  getAreaForCopy,
  insertCreator,
  insertSession,
} from "@/lib/db/create-session";
import { handleCreateSession, type CreateError } from "@/lib/flows/create-session";
import { newParticipantToken, setParticipantCookie } from "@/lib/participant";
import { lookupAreaByIdWithEnv, lookupAreaWithEnv } from "@/lib/places/server";
import { loadSessionView } from "@/lib/session-view";

export type CreateState = { error: string | null };

const ERROR_COPY: Record<CreateError, string> = {
  area_empty: "Add a city or neighbourhood.",
  area_invalid: "Try a city or neighbourhood (2 to 60 letters).",
  area_not_found: "We couldn't find that place. Try a city or neighbourhood.",
  area_too_precise: "That looks like an exact address. Try a neighbourhood or city.",
  failed: "Something went wrong. Try again?",
};

/**
 * Start a session: validate and resolve
 * the typed area once (or copy it on "Swipe again" via `fromCode`), create the
 * session and its creator, set the creator's cookie and go to the share screen.
 * A picked suggestion's `placeId` is resolved first, with
 * the typed text as fallback. The setup answers (occasion, when, time window) are validated
 * first; a bad post shows the generic failure. Input is validated in handleCreateSession (parseArea, Zod). Optional unnamed interest sets (chip ids) for a solo session are validated
 * with the setup answers. Never logs the area.
 */
export async function createSession(_prev: CreateState, formData: FormData): Promise<CreateState> {
  void _prev;
  const outcome = await handleCreateSession(
    {
      resolveArea: lookupAreaWithEnv,
      resolveAreaById: lookupAreaByIdWithEnv,
      loadResultsSession: async (c) => {
        const s = await loadSessionView(c, { skipShare: true });
        return s.view === "results" ? { sessionId: s.session.id } : null;
      },
      getAreaForCopy,
      now: () => new Date(),
      generateCode,
      insertSession,
      insertCreator,
      deleteSession,
      newToken: newParticipantToken,
      log: logEvent,
    },
    {
      area: formData.get("area"),
      fromCode: formData.get("fromCode"),
      placeId: formData.get("placeId"),
      occasion: formData.get("occasion"),
      when: formData.get("when"),
      timeStart: formData.get("timeStart"),
      timeEnd: formData.get("timeEnd"),
      groupSize: formData.get("groupSize"),
      day: formData.get("day"),
      mixIn: formData.getAll(MIX_IN_FIELD),
    },
  );
  if (!outcome.ok) return { error: ERROR_COPY[outcome.error] };
  try {
    await setParticipantCookie({ id: outcome.sessionId, code: outcome.code }, outcome.token);
  } catch {
    logEvent("session_create_failed");
    return { error: ERROR_COPY.failed };
  }
  redirect(`/s/${outcome.code}`);
}
