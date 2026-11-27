"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { accountEnv } from "@/lib/auth/env";
import { setMoveCookie } from "@/lib/auth/my-plans";
import { authPort } from "@/lib/auth/server";
import { PLANS_PATH, type PlansActionState } from "@/lib/core/my-plans";
import { logEvent } from "@/lib/core/log-event";
import { generateToken, hashToken } from "@/lib/core/token";
import { beginMatchRequest, beginSeatMove, getSavedPlan, removeSavedPlan } from "@/lib/db/my-plans";
import { getDeckActivities } from "@/lib/db/swipes";
import { handleRemovePlan } from "@/lib/flows/my-plans";
import { handleStartMove } from "@/lib/flows/my-plans-move";
import { handleRetryMatch, handleShowMatches, type MatchesDeps, type MatchesResult } from "@/lib/flows/my-plans-matches";
import { isSeatLive } from "@/lib/plan-seat";
import { getPlaceDetailsWithEnv } from "@/lib/places/server";

// The flow catches its own errors, so there is no try here and the redirect can throw freely.

export async function plansAction(_prev: PlansActionState, formData: FormData): Promise<PlansActionState> {
  const input = { op: formData.get("op"), id: formData.get("id") };
  if (input.op === "open") {
    const r = await handleStartMove(
      {
        available: accountEnv().available,
        auth: await authPort(),
        newCode: () => {
          const token = generateToken();
          return { token, hash: hashToken(token) };
        },
        begin: beginSeatMove,
        setMoveCookie,
        log: logEvent,
      },
      input,
    );
    if (r.kind === "signed_out") redirect(PLANS_PATH);
    return r;
  }
  if (input.op !== "remove") return { kind: "failed" };
  const r = await handleRemovePlan(
    { available: accountEnv().available, auth: await authPort(), remove: removeSavedPlan },
    input,
  );
  if (r.kind === "signed_out") redirect(PLANS_PATH);
  if (r.kind === "removed") refresh();
  return r;
}

async function matchesDeps(): Promise<MatchesDeps> {
  return {
    available: accountEnv().available,
    auth: await authPort(),
    getPlan: getSavedPlan,
    seatLive: isSeatLive,
    beginRequest: beginMatchRequest,
    activities: getDeckActivities,
    details: async (id) => {
      const d = await getPlaceDetailsWithEnv(id, { hours: false });
      return d.ok ? d.value : null;
    },
    log: logEvent,
  };
}

export async function showMatches(planId: string): Promise<MatchesResult> {
  const r = await handleShowMatches(await matchesDeps(), planId);
  if (r.kind === "signed_out") redirect(PLANS_PATH);
  return r;
}

export async function retryMatch(planId: string, index: number): Promise<MatchesResult> {
  const r = await handleRetryMatch(await matchesDeps(), planId, index);
  if (r.kind === "signed_out") redirect(PLANS_PATH);
  return r;
}
