import { NextResponse, type NextRequest } from "next/server";
import { PROXY_CHECK_HEADER, classifyAuthError, type AccountCookieOptions, type ProxyCheck } from "@/lib/core/account";
import { accountEnv } from "@/lib/auth/env";
import { makeAccountClient } from "@/lib/auth/supabase";

// Refreshes the account tokens before /account renders, so a rotated refresh token reaches the
// browser (a Server Component can't set cookies). Exactly /account: the Google start and callback
// handlers manage their own cookies, and session pages never see account cookies (R3).
// It tells the page whether its check reached Supabase (PROXY_CHECK_HEADER); the page never
// refreshes on its own, so a failed refresh here shows the couldn't-check view (R43).
export const config = { matcher: ["/account"] };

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
    return response;
  } catch {
    return NextResponse.next();
  }
}
