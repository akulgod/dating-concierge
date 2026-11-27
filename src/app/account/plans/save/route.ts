import { NextResponse, type NextRequest } from "next/server";
import { logEvent } from "@/lib/core/log-event";
import { PLANS_PATH } from "@/lib/core/my-plans";
import { hashToken } from "@/lib/core/token";
import { accountEnv } from "@/lib/auth/env";
import { clearSaveCookie, readSaveToken, setPlansNotice } from "@/lib/auth/my-plans";
import { authPort } from "@/lib/auth/server";
import { redeemPlanSave } from "@/lib/db/my-plans";
import { handleSaveRedeem } from "@/lib/flows/my-plans";
import { recordFinalMatches } from "@/lib/plan-seat";

// Finishes a pending plan save and lands on My Plans with no query. With no sign-in yet, or when
// Supabase can't be reached, the save cookie is kept until its own expiry.

const HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } as const;

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const r = await handleSaveRedeem({
      available: accountEnv().available,
      auth: await authPort(),
      token: await readSaveToken(),
      hash: hashToken,
      redeem: redeemPlanSave,
      recordMatches: recordFinalMatches,
      log: logEvent,
    });
    if (r.kind === "done") {
      await clearSaveCookie();
      await setPlansNotice(r.notice);
    }
  } catch {
    // ignored: the redirect is the same and the save cookie stays
  }
  return NextResponse.redirect(new URL(PLANS_PATH, request.url), { status: 303, headers: HEADERS });
}
