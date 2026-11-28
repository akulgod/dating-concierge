import { NextResponse, type NextRequest } from "next/server";
import { ACCOUNT_PATH, PROXY_CHECK_HEADER, accountCookieOptions, classifyAuthError, shouldClearNotice, type AccountCookieOptions, type ProxyCheck } from "@/lib/core/account";
import { PLANS_PATH, PROFILES_PATH } from "@/lib/core/my-plans";
import { accountEnv } from "@/lib/auth/env";
import { makeAccountClient } from "@/lib/auth/supabase";

// Refreshes the account tokens before /account renders, so a rotated refresh token reaches the
// browser (a Server Component can't set cookies). It runs for the account page, the My interests
// screen, My Plans and Friends & groups (page loads and their Server Action POSTs), by exact path: the Google start and callback
// handlers manage their own cookies, and session pages never see account cookies.
// Every new account sub-screen must be added to the matcher by name (never a wildcard).
// It tells the page whether its check reached Supabase (PROXY_CHECK_HEADER); the page never
// refreshes on its own, so a failed refresh here shows the couldn't-check view.
// An account page, My Plans or Friends & groups load also expires the one-shot notice cookie: the page still reads it
// from this request. My interests never shows the notice, so its loads leave the cookie alone.
// The save route (/account/plans/save) is not matched: it handles its own cookies.
export const config = { matcher: ["/account", "/account/interests", "/account/plans", "/account/profiles"] };

export async function proxy(request: NextRequest): Promise<NextResponse> {
  let available = false;
  try {
    available = accountEnv().available;
  } catch {
    available = false;
  }
  if (!available) return NextResponse.next();

  const written: { name: string; value: string; options: AccountCookieOptions }[] = [];
  let check: ProxyCheck = "unreachable";
  try {
    const client = makeAccountClient({
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const c of list) {
          request.cookies.set(c.name, c.value);
          written.push(c);
        }
      },
    });
    if (client !== null) {
      const { error } = await client.auth.getUser();
      check = error && classifyAuthError(error) === "unreachable" ? "unreachable" : "ok";
    }
  } catch {
    check = "unreachable";
  }

  try {
    request.headers.set(PROXY_CHECK_HEADER, check);
    const response = NextResponse.next({ request });
    for (const c of written) response.cookies.set(c.name, c.value, c.options);
    const notice = shouldClearNotice({ method: request.method, headers: request.headers, cookieNames: request.cookies.getAll().map((c) => c.name) });
    // Only the account page, My Plans and Friends & groups show the notice, so only their loads may expire it.
    const path = request.nextUrl.pathname;
    if (notice !== null && (path === ACCOUNT_PATH || path === PLANS_PATH || path === PROFILES_PATH)) response.cookies.set(notice, "", accountCookieOptions({ maxAge: 0 }, accountEnv().secure));
    return response;
  } catch {
    return NextResponse.next();
  }
}
