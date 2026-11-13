"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isValidCode } from "@/lib/core/code";
import { logEvent } from "@/lib/core/log-event";
import type { PicksState } from "@/lib/core/picks-input";
import { checkSwipe, isComplete } from "@/lib/core/swipe";
import { SwipeInputSchema, type SwipeResult } from "@/lib/core/swipe-input";
import { listActiveCatalogue } from "@/lib/db/catalogue";
import { claimPicks, fillMatchedIds } from "@/lib/db/picks";
import { insertGuest } from "@/lib/db/sessions";
import { insertSwipe, markFinished } from "@/lib/db/swipes";
import { ensureSessionDeck } from "@/lib/ensure-session-deck";
import { handlePicksSubmission, type SubmitPicksDeps } from "@/lib/flows/submit-picks";
import { matchInterestsWithEnv } from "@/lib/llm/server";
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

  const check = checkSwipe(state.caller, state.deck, activityId);
  if (check !== "ok") return { ok: false, reason: check };

  await insertSwipe(state.caller.id, activityId, liked);
  const finished = isComplete(state.deck, [...state.swipedIds, activityId]);
  if (finished) await markFinished(state.caller.id);
  return { ok: true, finished, match: false };
}

/** Repair path: all cards swiped but finished_at never got set (e.g. the last call failed). */
export async function finishSwiping(code: unknown): Promise<SwipeResult> {
  const parsed = CodeSchema.safeParse(code);
  if (!parsed.success) return { ok: false, reason: "invalid" };

  const state = await loadSessionView(parsed.data, { skipShare: true });
  if (state.view !== "swipe" || !state.caller) return { ok: false, reason: "not_allowed" };
  if (!isComplete(state.deck, state.swipedIds)) {
    return { ok: false, reason: "not_allowed" };
  }
  await markFinished(state.caller.id);
  return { ok: true, finished: true, match: false };
}

const picksDeps: SubmitPicksDeps = {
  // skipShare: a creator with no guest is in 'picks', not 'share'.
  loadView: async (c) => {
    const s = await loadSessionView(c, { skipShare: true });
    return { view: s.view, sessionId: s.session?.id ?? null, participantId: s.caller?.id ?? null };
  },
  claim: claimPicks,
  matchInterests: async (text) => matchInterestsWithEnv(text, await listActiveCatalogue()),
  fill: fillMatchedIds,
  ensureDeck: ensureSessionDeck,
  log: logEvent,
};

/**
 * Save picks once (preferences R3–R8, R25). Acts only when resolveView says
 * 'picks'. Never logs errors or text.
 */
export async function submitPicks(
  code: string,
  _prev: PicksState,
  formData: FormData,
): Promise<PicksState> {
  const outcome = await handlePicksSubmission(picksDeps, {
    code,
    categories: formData.getAll("category"),
    text: formData.get("text"),
  });
  if (outcome === "done") redirect(`/s/${code}`);
  return { error: "Something went wrong. Try again?" };
}
