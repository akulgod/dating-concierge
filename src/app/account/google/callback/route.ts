import { NextResponse, type NextRequest } from "next/server";
import { ACCOUNT_PATH, isVerifierCookie } from "@/lib/core/account";
import { logEvent } from "@/lib/core/log-event";
import { accountEnv } from "@/lib/auth/env";
import { authPort, clearAccountCookies, clearNotice, setNotice } from "@/lib/auth/server";
import { handleGoogleCallback } from "@/lib/flows/account";

// Completes Google sign-in. Reads only `code`; always lands on /account with no query (R11).

const HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } as const;

async function notice(): Promise<void> {
  try {
    await setNotice();
  } catch {
    // ignored: the redirect is the same
  }
}

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const code = request.nextUrl.searchParams.get("code");
    const r = await handleGoogleCallback(
      {
        available: accountEnv().available,
        auth: await authPort(),
        hasVerifier: request.cookies.getAll().some((c) => isVerifierCookie(c.name) && c.value !== ""),
        clearCookies: clearAccountCookies,
        log: logEvent,
      },
      code,
    );
    if (r.kind === "failed") await notice();
    if (r.kind === "signed_in") await clearNotice().catch(() => {});
  } catch {
    await notice();
  }
  return NextResponse.redirect(new URL(ACCOUNT_PATH, request.url), { status: 303, headers: HEADERS });
}
