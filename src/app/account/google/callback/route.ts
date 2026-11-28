import { NextResponse, type NextRequest } from "next/server";
import { ACCOUNT_PATH, accountCookieOptions, isVerifierCookie } from "@/lib/core/account";
import { NEXT_COOKIE, PLANS_PATH, PROFILES_PATH, afterSignInPath, parseNext } from "@/lib/core/my-plans";
import { hasPendingSave } from "@/lib/auth/my-plans";
import { logEvent } from "@/lib/core/log-event";
import { accountEnv } from "@/lib/auth/env";
import { authPort, clearAccountCookies, clearNotice, setNotice } from "@/lib/auth/server";
import { handleGoogleCallback } from "@/lib/flows/account";

// Completes Google sign-in. Reads only `code`; lands with no query.

const HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } as const;

async function notice(): Promise<void> {
  try {
    await setNotice();
  } catch {
    // ignored: the redirect is the same
  }
}

export async function GET(request: NextRequest): Promise<Response> {
  const next = parseNext(request.cookies.get(NEXT_COOKIE)?.value);
  let pendingSave = false;
  let path: string = ACCOUNT_PATH;
  if (next === "plans") path = PLANS_PATH;
  if (next === "profiles") path = PROFILES_PATH;
  try {
    pendingSave = await hasPendingSave();
    if (pendingSave) path = PLANS_PATH;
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
    if (r.kind === "signed_in") {
      await clearNotice().catch(() => {});
      path = afterSignInPath({ pendingSave, next });
    }
  } catch {
    await notice();
  }
  const res = NextResponse.redirect(new URL(path, request.url), { status: 303, headers: HEADERS });
  res.cookies.set(NEXT_COOKIE, "", accountCookieOptions({ maxAge: 0 }, accountEnv().secure));
  return res;
}
