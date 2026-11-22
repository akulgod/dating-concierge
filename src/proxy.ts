import { NextResponse, type NextRequest } from "next/server";
import { accountEnv } from "@/lib/auth/env";
import { makeAccountClient } from "@/lib/auth/supabase";

// Refreshes the account tokens before /account renders, so a rotated refresh token reaches the
// browser (a Server Component can't set cookies). Exactly /account: the Google start and callback
// handlers manage their own cookies, and session pages never see account cookies (R3).
export const config = { matcher: ["/account"] };

export async function proxy(request: NextRequest): Promise<NextResponse> {
  try {
    if (!accountEnv().available) return NextResponse.next();
    let response = NextResponse.next({ request });
    const client = makeAccountClient({
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const c of list) request.cookies.set(c.name, c.value);
        response = NextResponse.next({ request });
        for (const c of list) response.cookies.set(c.name, c.value, c.options);
      },
    });
    if (client === null) return NextResponse.next();
    await client.auth.getUser();
    return response;
  } catch {
    return NextResponse.next();
  }
}
