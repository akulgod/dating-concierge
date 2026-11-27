"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { accountEnv } from "@/lib/auth/env";
import { authPort } from "@/lib/auth/server";
import { PLANS_PATH, type PlansActionState } from "@/lib/core/my-plans";
import { removeSavedPlan } from "@/lib/db/my-plans";
import { handleRemovePlan } from "@/lib/flows/my-plans";

// The flow catches its own errors, so there is no try here and the redirect can throw freely.

export async function plansAction(_prev: PlansActionState, formData: FormData): Promise<PlansActionState> {
  const input = { op: formData.get("op"), id: formData.get("id") };
  if (input.op !== "remove") return { kind: "failed" };
  const r = await handleRemovePlan(
    { available: accountEnv().available, auth: await authPort(), remove: removeSavedPlan },
    input,
  );
  if (r.kind === "signed_out") redirect(PLANS_PATH);
  if (r.kind === "removed") refresh();
  return r;
}
