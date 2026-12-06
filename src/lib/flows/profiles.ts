import { z } from "zod";
import { summariseAccount, type UserCheck } from "@/lib/core/account";
import type { LogEvent } from "@/lib/core/log-event";
import {
  friendItems,
  parseProfileSave,
  sortProfiles,
  toAskRow,
  toProfileRow,
  type AskRow,
  type ProfileActionState,
  type ProfileKind,
  type ProfileRow,
} from "@/lib/core/profiles";
import type { AuthPort } from "./account";

export type ProfilesView =
  | { kind: "unavailable" }
  | { kind: "unreachable" }
  | { kind: "load_failed" }
  | { kind: "signed_out"; googleFailed: boolean }
  | { kind: "signed_in"; profiles: ProfileRow[]; asks: AskRow[] };

type Auth = Pick<AuthPort, "getUser"> | null;

async function check(auth: Pick<AuthPort, "getUser">): Promise<UserCheck> {
  try {
    return await auth.getUser();
  } catch {
    return { kind: "unreachable" };
  }
}

// The page can't write cookies, so unless the proxy's check reached Supabase it never calls
// getUser() itself (which could refresh tokens).
export async function loadProfiles(deps: {
  available: boolean;
  auth: Auth;
  proxyCheck: string | null;
  googleFailed: boolean;
  list(userId: string): Promise<unknown[]>;
  log(e: LogEvent): void;
}): Promise<ProfilesView> {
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
  if (r.kind !== "user" || summariseAccount(r.user) === null) {
    return { kind: "signed_out", googleFailed: deps.googleFailed };
  }
  let raw: unknown[];
  try {
    raw = await deps.list(r.user.id);
  } catch {
    deps.log("profiles_load_failed");
    return { kind: "load_failed" };
  }
  const rows = raw.map(toProfileRow).filter((row): row is ProfileRow => row !== null);
  const asks = friendItems(
    [],
    raw.map(toAskRow).filter((a): a is AskRow => a !== null),
  ).map((i) => i.row as AskRow);
  return { kind: "signed_in", profiles: sortProfiles(rows), asks };
}

type Result = ProfileActionState | { kind: "signed_out" };

export async function handleSaveProfile(
  deps: {
    available: boolean;
    auth: Auth;
    create(
      userId: string,
      p: { kind: ProfileKind; name: string; key: string; interests: readonly string[] },
    ): Promise<"created" | "limit" | "duplicate">;
    update(
      userId: string,
      id: string,
      p: { name: string; key: string; interests: readonly string[] },
    ): Promise<"updated" | "not_found" | "duplicate">;
    log(e: LogEvent): void;
  },
  input: { id: unknown; kind: unknown; name: unknown; interests: unknown[] },
): Promise<Result> {
  if (!deps.available || deps.auth === null) return { kind: "signed_out" };
  const r = await check(deps.auth);
  if (r.kind === "unreachable") {
    deps.log("account_check_failed");
    return { kind: "failed" };
  }
  if (r.kind !== "user" || summariseAccount(r.user) === null) return { kind: "signed_out" };
  const parsed = parseProfileSave(input);
  if ("error" in parsed) {
    return parsed.error === "invalid" ? { kind: "failed" } : { kind: parsed.error };
  }
  try {
    const out =
      parsed.op === "create"
        ? await deps.create(r.user.id, {
            kind: parsed.kind,
            name: parsed.name,
            key: parsed.key,
            interests: parsed.interests,
          })
        : await deps.update(r.user.id, parsed.id, {
            name: parsed.name,
            key: parsed.key,
            interests: parsed.interests,
          });
    if (out === "created" || out === "updated") return { kind: "saved" };
    if (out === "duplicate") return { kind: "name_taken" };
    if (out === "limit") return { kind: "limit" };
    return { kind: "not_found" };
  } catch {
    deps.log("profiles_save_failed");
    return { kind: "failed" };
  }
}

export async function handleDeleteProfile(
  deps: {
    available: boolean;
    auth: Auth;
    remove(userId: string, id: string): Promise<boolean>;
    log(e: LogEvent): void;
  },
  input: { id: unknown },
): Promise<Result> {
  if (!deps.available || deps.auth === null) return { kind: "signed_out" };
  const r = await check(deps.auth);
  if (r.kind === "unreachable") {
    deps.log("account_check_failed");
    return { kind: "failed" };
  }
  if (r.kind !== "user" || summariseAccount(r.user) === null) return { kind: "signed_out" };
  const id = z.uuid().safeParse(input.id);
  if (!id.success) return { kind: "not_found" };
  try {
    return (await deps.remove(r.user.id, id.data)) ? { kind: "deleted" } : { kind: "not_found" };
  } catch {
    deps.log("profiles_delete_failed");
    return { kind: "failed" };
  }
}
