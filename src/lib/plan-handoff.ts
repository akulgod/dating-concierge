import "server-only";
import { cookies } from "next/headers";
import { SAVE_COOKIE, SAVE_COOKIE_MAX_AGE_S, SAVE_COOKIE_PATH } from "@/lib/core/plan-handoff";

/** Server Functions only. The cookie is sent only to the account area, which redeems it. */
export async function setSaveCookie(token: string): Promise<void> {
  (await cookies()).set(SAVE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: SAVE_COOKIE_PATH,
    maxAge: SAVE_COOKIE_MAX_AGE_S,
  });
}
