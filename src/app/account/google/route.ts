import { NextResponse } from "next/server";
import { ACCOUNT_PATH, PROFILES_PATH, accountCookieOptions, canonicalAccountUrl } from "@/lib/core/account";
import { NEXT_COOKIE, NEXT_COOKIE_MAX_AGE_S, NEXT_FIELD, PLANS_PATH, parseNext } from "@/lib/core/my-plans";
import { logEvent } from "@/lib/core/log-event";
import { accountEnv } from "@/lib/auth/env";
import { cookies } from "next/headers";
import { authPort, googleRedirectTo, setNotice } from "@/lib/auth/server";
import { handleGoogleStart } from "@/lib/flows/account";

// Starts Google sign-in. POST only, so a link or prefetch can't start a flow.

const HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } as const;

function to(url: string | URL): Response {
  return NextResponse.redirect(url, { status: 303, headers: HEADERS });
}

async function notice(): Promise<void> {
  try {
    await setNotice();
  } catch {
    // ignored: the redirect is the same
  }
}

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData().catch(() => null);
  const next = parseNext(form?.get(NEXT_FIELD));
  const back = next === "plans" ? PLANS_PATH : next === "profiles" ? PROFILES_PATH : ACCOUNT_PATH;
  const fallback = new URL(back, request.url);
  try {
    const env = accountEnv();
    // Starts nothing on a non-canonical host; the person signs in from the canonical page.
    const canonical = env.available
      ? canonicalAccountUrl(request.url, env.siteUrl, back)
      : null;
    if (canonical !== null) return to(canonical);
    const r = await handleGoogleStart({
      available: env.available,
      auth: await authPort(),
      redirectTo: googleRedirectTo(),
      supabaseUrl: env.url ?? "",
      log: logEvent,
    });
    if (r.kind === "redirect") {
      if (next !== null) {
        (await cookies()).set(NEXT_COOKIE, next, accountCookieOptions({ maxAge: NEXT_COOKIE_MAX_AGE_S }, env.secure));
      }
      return to(r.to);
    }
    if (r.kind === "failed") await notice();
    return to(fallback);
  } catch {
    await notice();
    return to(fallback);
  }
}
