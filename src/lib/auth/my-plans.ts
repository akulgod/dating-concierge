import "server-only";
import { cookies, headers } from "next/headers";
import { after, connection } from "next/server";
import { NOTICE_COOKIE, NOTICE_MAX_AGE_S, PROXY_CHECK_HEADER, accountCookieOptions } from "@/lib/core/account";
import { logEvent } from "@/lib/core/log-event";
import { parsePlansNotice } from "@/lib/core/my-plans";
import { MOVE_COOKIE_MAX_AGE_S, SAVE_COOKIE, moveCookieName } from "@/lib/core/plan-handoff";
import { isWellFormedToken } from "@/lib/core/token";
import { listSavedPlans } from "@/lib/db/my-plans";
import { loadMyPlans, type PlansView } from "@/lib/flows/my-plans";
import { loadSeatStatus, recordSeatMatches } from "@/lib/plan-seat";
import { accountEnv } from "./env";
import { authPort } from "./server";

// The My Plans loader. In src/lib/auth because session code may never import it (accounts-separation).

/** The save cookie's token when it is well formed, otherwise null. */
export async function readSaveToken(): Promise<string | null> {
  const value = (await cookies()).get(SAVE_COOKIE)?.value;
  return value && isWellFormedToken(value) ? value : null;
}

export async function hasPendingSave(): Promise<boolean> {
  return (await readSaveToken()) !== null;
}

export async function clearSaveCookie(): Promise<void> {
  (await cookies()).set(SAVE_COOKIE, "", accountCookieOptions({ maxAge: 0 }, accountEnv().secure));
}

export async function setPlansNotice(value: string): Promise<void> {
  (await cookies()).set(NOTICE_COOKIE, value, accountCookieOptions({ maxAge: NOTICE_MAX_AGE_S }, accountEnv().secure));
}

// The only cookie the account area sets on a session path. It carries a move code, never a seat secret.
export async function setMoveCookie(sessionId: string, code: string, token: string): Promise<void> {
  (await cookies()).set(moveCookieName(sessionId), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: accountEnv().secure,
    path: `/s/${code}`,
    maxAge: MOVE_COOKIE_MAX_AGE_S,
  });
}

export async function loadPlansView(): Promise<PlansView> {
  // auth-js reads Date.now() while loading the session; wait for a real request first.
  await connection();
  const proxyCheck = (await headers()).get(PROXY_CHECK_HEADER);
  const notice = parsePlansNotice((await cookies()).get(NOTICE_COOKIE)?.value);
  const pendingSave = await hasPendingSave();
  return loadMyPlans({
    available: accountEnv().available,
    auth: await authPort(),
    proxyCheck,
    notice,
    pendingSave,
    list: listSavedPlans,
    seat: loadSeatStatus,
    recordMatches: (participantId) => after(() => recordSeatMatches(participantId)),
    log: logEvent,
  });
}
