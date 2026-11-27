import type { LogEvent } from "@/lib/core/log-event";
import { summariseAccount, type UserCheck } from "@/lib/core/account";
import { PlansActionInputSchema, type PlansActionState } from "@/lib/core/my-plans";
import { movePath } from "@/lib/core/plan-handoff";
import type { AuthPort } from "./account";

export async function handleStartMove(
  deps: {
    available: boolean;
    auth: Pick<AuthPort, "getUser"> | null;
    newCode(): { token: string; hash: string };
    begin(
      userId: string,
      planId: string,
      codeHash: string,
    ): Promise<{ result: "ok" | "limited" | "invalid"; sessionId: string | null; code: string | null }>;
    setMoveCookie(sessionId: string, code: string, token: string): Promise<void>;
    log(e: LogEvent): void;
  },
  input: unknown,
): Promise<PlansActionState | { kind: "signed_out" }> {
  const parsed = PlansActionInputSchema.safeParse(input);
  if (!parsed.success || parsed.data.op !== "open") return { kind: "failed" };
  if (!deps.available || deps.auth === null) return { kind: "signed_out" };
  let r: UserCheck;
  try {
    r = await deps.auth.getUser();
  } catch {
    return { kind: "failed" };
  }
  if (r.kind === "unreachable") return { kind: "failed" };
  if (r.kind !== "user" || summariseAccount(r.user) === null) return { kind: "signed_out" };
  try {
    const move = deps.newCode();
    const res = await deps.begin(r.user.id, parsed.data.id, move.hash);
    if (res.result === "limited") return { kind: "limited" };
    if (res.result !== "ok" || res.sessionId === null || res.code === null) return { kind: "failed" };
    await deps.setMoveCookie(res.sessionId, res.code, move.token);
    return { kind: "open", href: movePath(res.code) };
  } catch {
    deps.log("my_plans_move_failed");
    return { kind: "failed" };
  }
}
