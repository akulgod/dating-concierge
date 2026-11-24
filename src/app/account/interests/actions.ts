"use server";

import { redirect } from "next/navigation";
import { INTEREST_FIELD, INTERESTS_PATH, type InterestsSaveState } from "@/lib/core/interests";
import { logEvent } from "@/lib/core/log-event";
import { accountEnv } from "@/lib/auth/env";
import { authPort } from "@/lib/auth/server";
import { writeAccountInterests } from "@/lib/db/accounts";
import { handleSaveInterests } from "@/lib/flows/interests";

// The flow catches its own errors, so there is no try here and the redirect can throw freely.

export async function saveInterests(_prev: InterestsSaveState, formData: FormData): Promise<InterestsSaveState> {
  const input = formData instanceof FormData ? formData.getAll(INTEREST_FIELD) : null;
  const r = await handleSaveInterests(
    { available: accountEnv().available, auth: await authPort(), write: writeAccountInterests, log: logEvent },
    input,
  );
  if (r.kind === "signed_out") redirect(INTERESTS_PATH);
  return r;
}
