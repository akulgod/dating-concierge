"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { isValidCode } from "@/lib/core/code";
import { logEvent } from "@/lib/core/log-event";
import type { PicksState } from "@/lib/core/picks-input";
import { isComplete } from "@/lib/core/swipe";
import type { SwipeResult } from "@/lib/core/swipe-input";
import { listActiveCatalogue } from "@/lib/db/catalogue";
import { claimPicks, fillPick } from "@/lib/db/picks";
import { insertGuest } from "@/lib/db/sessions";
import { getSavedAnswers, insertSwipe, markFinished } from "@/lib/db/swipes";
import { ensureParticipantDeck } from "@/lib/ensure-participant-deck";
import { handleSwipe, type RecordSwipeDeps } from "@/lib/flows/record-swipe";
import { handlePicksSubmission, type SubmitPicksDeps } from "@/lib/flows/submit-picks";
import { ensurePool } from "@/lib/ensure-pool";
import { matchInterestsWithEnv, matchPlacesInterestsWithEnv } from "@/lib/llm/server";
import { newParticipantToken, setParticipantCookie } from "@/lib/participant";
import { recordFinalMatches } from "@/lib/plan-seat";
import { loadSessionView } from "@/lib/session-view";

const CodeSchema = z.string().refine(isValidCode);

/**
 * Claim the guest spot. Only acts when resolveView says 'join' for this
 * caller; every other outcome (already a participant, full, expired, lost the
 * race) just goes back to the link, which then renders the right screen.
 */
export async function joinSession(code: unknown): Promise<never> {
  const parsed = CodeSchema.safeParse(code);
  if (!parsed.success) redirect("/");

  const state = await loadSessionView(parsed.data, { skipShare: false });
  if (state.view === "join") {
    const { token, tokenHash } = newParticipantToken();
    // The capacity trigger (session full) means someone took the last spot: the page shows 'full'.
    if ((await insertGuest(state.session.id, tokenHash)) === "ok") {
      await setParticipantCookie(state.session, token);
    }
  }
  redirect(`/s/${parsed.data}`);
}

const swipeDeps: RecordSwipeDeps = {
  loadView: async (code) => {
    const s = await loadSessionView(code, { skipShare: true });
    if (s.view === "not_found") {
      return {
        view: "not_found",
        sessionId: null,
        callerId: null,
        otherId: null,
        groupSize: 2,
        progress: null,
        round: 1,
        cards: [],
        roundFinishedAt: null,
        swipedIds: [],
      };
    }
    const caller = s.caller;
    return {
      view: s.view,
      sessionId: s.session.id,
      callerId: caller?.id ?? null,
      otherId: s.otherId,
      groupSize: s.session.groupSize,
      progress: s.progress,
      round: s.round,
      cards: s.cards,
      roundFinishedAt: caller ? (s.round === 1 ? caller.finishedAt : caller.round2FinishedAt) : null,
      swipedIds: s.swipedIds,
    };
  },
  insertSwipe,
  markFinished,
  getSavedAnswers,
  onFinished: (sid) => after(() => recordFinalMatches(sid)),
};

/**
 * Save one swipe. Logic in handleSwipe; the reply's `match`
 * is the live-match signal.
 */
export async function recordSwipe(input: unknown): Promise<SwipeResult> {
  return handleSwipe(swipeDeps, input);
}

/** Repair path: all cards swiped but finished_at never got set (e.g. the last call failed). */
export async function finishSwiping(code: unknown): Promise<SwipeResult> {
  const parsed = CodeSchema.safeParse(code);
  if (!parsed.success) return { ok: false, reason: "invalid" };

  const state = await loadSessionView(parsed.data, { skipShare: true });
  if (state.view !== "swipe" || !state.caller) return { ok: false, reason: "not_allowed" };
  if (!isComplete(state.cards, state.swipedIds)) {
    return { ok: false, reason: "not_allowed" };
  }
  await markFinished(state.caller.id, state.round);
  after(() => recordFinalMatches(state.session.id));
  return { ok: true, finished: true, match: false };
}

const picksDeps: SubmitPicksDeps = {
  // skipShare: a creator with no guest is in 'picks', not 'share'.
  loadView: async (c) => {
    const s = await loadSessionView(c, { skipShare: true });
    return {
      view: s.view,
      sessionId: s.session?.id ?? null,
      participantId: s.caller?.id ?? null,
      chipSet: s.view === "not_found" ? "classic" : s.chipSet,
      poolPending: s.view !== "not_found" && s.session.poolStatus === "pending",
    };
  },
  claim: claimPicks,
  matchInterests: async (text, sessionId, places) => {
    const catalogue = await listActiveCatalogue();
    return places
      ? matchPlacesInterestsWithEnv(text, catalogue, sessionId)
      : { ids: await matchInterestsWithEnv(text, catalogue, sessionId), query: null };
  },
  fill: fillPick,
  ensureDeck: ensureParticipantDeck,
  schedulePoolBuild: (id) => after(() => ensurePool(id)),
  log: logEvent,
};

/**
 * Save picks once. Acts only when resolveView says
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
