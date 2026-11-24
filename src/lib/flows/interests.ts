import type { LogEvent } from "@/lib/core/log-event";
import { summariseAccount, type UserCheck } from "@/lib/core/account";
import { parseInterests, visibleInterests, type InterestId } from "@/lib/core/interests";
import type { AuthPort } from "./account";

export type InterestsView =
  | { kind: "unavailable" }
  | { kind: "unreachable" }
  | { kind: "load_failed" }
  | { kind: "signed_out" }
  | { kind: "signed_in"; selected: InterestId[] };

export type InterestsSaveResult =
  | { kind: "saved"; selected: InterestId[] }
  | { kind: "cleared" }
  | { kind: "failed" }
  | { kind: "signed_out" };

async function check(auth: Pick<AuthPort, "getUser">): Promise<UserCheck> {
  try {
    return await auth.getUser();
  } catch {
    return { kind: "unreachable" };
  }
}

// `proxyCheck` is the proxy's check header. The page can't write cookies, so unless the proxy's
// check reached Supabase it never calls getUser() itself (which could refresh tokens).
export async function loadInterests(deps: {
  available: boolean;
  auth: Pick<AuthPort, "getUser"> | null;
  proxyCheck: string | null;
  read(userId: string): Promise<unknown>;
  log(e: LogEvent): void;
}): Promise<InterestsView> {
  if (!deps.available || deps.auth === null) return { kind: "unavailable" };
  if (deps.proxyCheck !== "ok") {
    deps.log("account_check_failed");
    return { kind: "unreachable" };
  }
  const r = await check(deps.auth);
  if (r.kind === "unreachable") {
    deps.log("account_check_failed");
    return { kind: "unreachable" };
  }
  if (r.kind !== "user" || summariseAccount(r.user) === null) return { kind: "signed_out" };
  let raw: unknown;
  try {
    raw = await deps.read(r.user.id);
  } catch {
    deps.log("interests_load_failed");
    return { kind: "load_failed" };
  }
  return { kind: "signed_in", selected: visibleInterests(raw) };
}

export async function handleSaveInterests(
  deps: {
    available: boolean;
    auth: Pick<AuthPort, "getUser"> | null;
    write(userId: string, ids: readonly InterestId[]): Promise<void>;
    log(e: LogEvent): void;
  },
  input: unknown,
): Promise<InterestsSaveResult> {
  if (!deps.available || deps.auth === null) return { kind: "signed_out" };
  const ids = parseInterests(input);
  if (ids === null) return { kind: "failed" };
  const r = await check(deps.auth);
  if (r.kind === "unreachable") {
    deps.log("account_check_failed");
    return { kind: "failed" };
  }
  if (r.kind !== "user" || summariseAccount(r.user) === null) return { kind: "signed_out" };
  try {
    await deps.write(r.user.id, ids);
  } catch {
    deps.log("interests_save_failed");
    return { kind: "failed" };
  }
  return ids.length === 0 ? { kind: "cleared" } : { kind: "saved", selected: ids };
}
