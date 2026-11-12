"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isValidCode } from "@/lib/core/code";
import { checkSwipe, isComplete } from "@/lib/core/swipe";
import { SwipeInputSchema, type SwipeResult } from "@/lib/core/swipe-input";
import { getSwipedActivityIds, insertGuest } from "@/lib/db/sessions";
import { insertSwipe, markFinished } from "@/lib/db/swipes";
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
      await setParticipantCookie(state.session, token);
    }
  }
  redirect(`/s/${parsed.data}`);
}

/**
 * Save one swipe (R8–R10). Acts only when resolveView says 'swipe' for this
 * caller (skipShare: a creator's first swipe may come from the share screen).
 * Returns nothing about the other person.
 */
export async function recordSwipe(input: unknown): Promise<SwipeResult> {
  const parsed = SwipeInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { code, activityId, liked } = parsed.data;

  const state = await loadSessionView(code, { skipShare: true });
  if (state.view !== "swipe" || !state.caller) return { ok: false, reason: "not_allowed" };

  const check = checkSwipe(state.caller, state.session.deck, activityId);
  if (check !== "ok") return { ok: false, reason: check };

  await insertSwipe(state.caller.id, activityId, liked);
  const finished = isComplete(state.session.deck, await getSwipedActivityIds(state.caller.id));
  if (finished) await markFinished(state.caller.id);
  return { ok: true, finished };
}

/** Repair path: all cards swiped but finished_at never got set (e.g. the last call failed). */
export async function finishSwiping(code: unknown): Promise<SwipeResult> {
  const parsed = CodeSchema.safeParse(code);
  if (!parsed.success) return { ok: false, reason: "invalid" };

  const state = await loadSessionView(parsed.data, { skipShare: true });
  if (state.view !== "swipe" || !state.caller) return { ok: false, reason: "not_allowed" };
  if (!isComplete(state.session.deck, await getSwipedActivityIds(state.caller.id))) {
    return { ok: false, reason: "not_allowed" };
  }
  await markFinished(state.caller.id);
  return { ok: true, finished: true };
}
