"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isValidCode } from "@/lib/core/code";
import { insertGuest } from "@/lib/db/sessions";
import { newParticipantToken, setParticipantCookie } from "@/lib/participant";
import { loadSessionView } from "@/lib/session-view";

const CodeSchema = z.string().refine(isValidCode);

/**
 * Claim the guest spot (R4). Only acts when resolveView says 'join' for this
 * caller; every other outcome (already a participant, full, expired, lost the
 * race) just goes back to the link, which then renders the right screen.
 */
export async function joinSession(code: unknown): Promise<never> {
  const parsed = CodeSchema.safeParse(code);
  if (!parsed.success) redirect("/");

  const state = await loadSessionView(parsed.data, { skipShare: false });
  if (state.view === "join") {
    const { token, tokenHash } = newParticipantToken();
    // A unique(session_id, role) violation means someone joined first: the page shows 'full'.
    if ((await insertGuest(state.session.id, tokenHash)) === "ok") {
      await setParticipantCookie(state.session.id, token);
    }
  }
  redirect(`/s/${parsed.data}`);
}
