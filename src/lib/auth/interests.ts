import "server-only";
import { headers } from "next/headers";
import { PROXY_CHECK_HEADER } from "@/lib/core/account";
import { logEvent } from "@/lib/core/log-event";
import { readAccountInterests } from "@/lib/db/accounts";
import { loadInterests, type InterestsView } from "@/lib/flows/interests";
import { accountEnv } from "./env";
import { authPort } from "./server";

// The My interests loader. In src/lib/auth because session code may never import it (accounts-separation).
export async function loadInterestsView(): Promise<InterestsView> {
  return loadInterests({
    available: accountEnv().available,
    auth: await authPort(),
    proxyCheck: (await headers()).get(PROXY_CHECK_HEADER),
    read: readAccountInterests,
    log: logEvent,
  });
}
