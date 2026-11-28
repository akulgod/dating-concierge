import "server-only";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { NOTICE_COOKIE, PROXY_CHECK_HEADER } from "@/lib/core/account";
import { logEvent } from "@/lib/core/log-event";
import { parsePlansNotice } from "@/lib/core/my-plans";
import { listProfiles } from "@/lib/db/profiles";
import { loadProfiles, type ProfilesView } from "@/lib/flows/profiles";
import { accountEnv } from "./env";
import { authPort } from "./server";

// The profiles loader. In src/lib/auth because session code may never import it (accounts-separation).
export async function loadProfilesView(): Promise<ProfilesView> {
  // auth-js reads Date.now() while loading the session; wait for a real request first.
  await connection();
  const proxyCheck = (await headers()).get(PROXY_CHECK_HEADER);
  const googleFailed = parsePlansNotice((await cookies()).get(NOTICE_COOKIE)?.value) === "google_failed";
  return loadProfiles({
    available: accountEnv().available,
    auth: await authPort(),
    proxyCheck,
    googleFailed,
    list: listProfiles,
    log: logEvent,
  });
}
