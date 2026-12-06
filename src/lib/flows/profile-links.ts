import { z } from "zod";
import { summariseAccount, type UserCheck } from "@/lib/core/account";
import type { LogEvent } from "@/lib/core/log-event";
import { LINK_ROW_OPS, type AskState, type LinkRowState } from "@/lib/core/profile-links";
import { normaliseProfileName } from "@/lib/core/profiles";
import type { AuthPort } from "./account";

type Auth = Pick<AuthPort, "getUser"> | null;
type Coded = { code: string; hash: string };

async function check(auth: Pick<AuthPort, "getUser">): Promise<UserCheck> {
  try {
    return await auth.getUser();
  } catch {
    return { kind: "unreachable" };
  }
}

export async function handleAskFriend(
  deps: {
    available: boolean;
    auth: Auth;
    newCode(): Coded;
    ask(
      userId: string,
      p: { name: string; key: string; hash: string },
    ): Promise<"created" | "limit" | "waiting_limit" | "duplicate">;
    log(e: LogEvent): void;
  },
  input: { name: unknown },
): Promise<AskState | { kind: "signed_out" }> {
  if (!deps.available || deps.auth === null) return { kind: "signed_out" };
  const name = normaliseProfileName(input.name);
  if (!name.ok) return { kind: "name_invalid" };
  const r = await check(deps.auth);
  if (r.kind === "unreachable") {
    deps.log("account_check_failed");
    return { kind: "failed" };
  }
  if (r.kind !== "user" || summariseAccount(r.user) === null) return { kind: "signed_out" };
  try {
    const { code, hash } = deps.newCode();
    const out = await deps.ask(r.user.id, { name: name.name, key: name.key, hash });
    if (out === "created") return { kind: "asked", name: name.name, code };
    if (out === "duplicate") return { kind: "name_taken" };
    return { kind: out };
  } catch {
    deps.log("profile_link_create_failed");
    return { kind: "failed" };
  }
}

export async function handleLinkRow(
  deps: {
    available: boolean;
    auth: Auth;
    newCode(): Coded;
    renew(userId: string, id: string, hash: string): Promise<"renewed" | "not_found">;
    stop(userId: string, id: string): Promise<"stopped" | "not_found">;
    rename(
      userId: string,
      id: string,
      p: { name: string; key: string },
    ): Promise<"renamed" | "not_found" | "duplicate">;
    log(e: LogEvent): void;
  },
  input: { op: unknown; id: unknown; name: unknown },
): Promise<LinkRowState | { kind: "signed_out" }> {
  if (!deps.available || deps.auth === null) return { kind: "signed_out" };
  const op = LINK_ROW_OPS.find((o) => o === input.op);
  if (op === undefined) return { kind: "failed" };
  const name = op === "rename" ? normaliseProfileName(input.name) : null;
  if (name !== null && !name.ok) return { kind: "name_invalid" };
  const r = await check(deps.auth);
  if (r.kind === "unreachable") {
    deps.log("account_check_failed");
    return { kind: "failed" };
  }
  if (r.kind !== "user" || summariseAccount(r.user) === null) return { kind: "signed_out" };
  const id = z.uuid().safeParse(input.id);
  if (!id.success) return { kind: "not_found" };
  const userId = r.user.id;
  if (op === "new_link") {
    try {
      const { code, hash } = deps.newCode();
      const out = await deps.renew(userId, id.data, hash);
      return out === "renewed" ? { kind: "linked", code } : { kind: "not_found" };
    } catch {
      deps.log("profile_link_create_failed");
      return { kind: "failed" };
    }
  }
  try {
    if (op === "stop_link") {
      return (await deps.stop(userId, id.data)) === "stopped" ? { kind: "stopped" } : { kind: "not_found" };
    }
    if (name === null || !name.ok) return { kind: "failed" };
    const out = await deps.rename(userId, id.data, { name: name.name, key: name.key });
    if (out === "renamed") return { kind: "renamed" };
    return out === "duplicate" ? { kind: "name_taken" } : { kind: "not_found" };
  } catch {
    deps.log("profiles_save_failed");
    return { kind: "failed" };
  }
}
