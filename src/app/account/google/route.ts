import { NextResponse } from "next/server";
import { ACCOUNT_PATH, canonicalAccountUrl } from "@/lib/core/account";
import { logEvent } from "@/lib/core/log-event";
import { accountEnv } from "@/lib/auth/env";
import { authPort, googleRedirectTo, setNotice } from "@/lib/auth/server";
import { handleGoogleStart } from "@/lib/flows/account";

// Starts Google sign-in. POST only, so a link or prefetch can't start a flow (accounts R10).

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
  try {
    const env = accountEnv();
    // Starts nothing on a non-canonical host; the person signs in from the canonical page.
    const canonical = env.available ? canonicalAccountUrl(request.url, env.siteUrl) : null;
    if (canonical !== null) return to(canonical);
    const r = await handleGoogleStart({
      available: env.available,
      auth: await authPort(),
      redirectTo: googleRedirectTo(),
      supabaseUrl: env.url ?? "",
      log: logEvent,
    });
    if (r.kind === "redirect") return to(r.to);
    if (r.kind === "failed") await notice();
    return to(new URL(ACCOUNT_PATH, request.url));
  } catch {
    await notice();
    return to(new URL(ACCOUNT_PATH, request.url));
  }
}
