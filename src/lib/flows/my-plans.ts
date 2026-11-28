import type { LogEvent } from "@/lib/core/log-event";
import { summariseAccount, type UserCheck } from "@/lib/core/account";
import {
  PlansActionInputSchema,
  toPlanRow,
  type PlanRowData,
  type PlansActionState,
  type PlansNotice,
  type SavedPlanRecord,
} from "@/lib/core/my-plans";
import type { SeatStatus } from "@/lib/core/plan-handoff";
import type { AuthPort } from "./account";

type SaveNotice = "plan_saved" | "plan_already" | "plan_save_failed";

export type PlansView =
  | { kind: "unavailable" }
  | { kind: "unreachable" }
  | { kind: "load_failed" }
  | { kind: "signed_out"; pendingSave: boolean; googleFailed: boolean }
  | { kind: "signed_in"; rows: PlanRowData[]; notice: SaveNotice | null };

async function check(auth: Pick<AuthPort, "getUser">): Promise<UserCheck> {
  try {
    return await auth.getUser();
  } catch {
    return { kind: "unreachable" };
  }
}

// `proxyCheck` is the proxy's check header: unless it reached Supabase, the page never calls getUser()
// itself (which could refresh tokens during render).
export async function loadMyPlans(deps: {
  available: boolean;
  auth: Pick<AuthPort, "getUser"> | null;
  proxyCheck: string | null;
  notice: PlansNotice;
  pendingSave: boolean;
  list(userId: string): Promise<SavedPlanRecord[]>;
  seat(participantId: string): Promise<SeatStatus | null>;
  /** Schedules the idempotent recording of a seat's final matches; never rejects. */
  recordMatches(participantId: string): void;
  log(e: LogEvent): void;
}): Promise<PlansView> {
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
    return { kind: "signed_out", pendingSave: deps.pendingSave, googleFailed: deps.notice === "google_failed" };
  }
  try {
    const records = await deps.list(r.user.id);
    // Seats load in parallel. One that fails to load shows as its snapshot row rather than failing
    // the whole list.
    const ids = [...new Set(records.flatMap((rec) => (rec.participantId === null ? [] : [rec.participantId])))];
    let seatFailed = false;
    const loaded = await Promise.all(
      ids.map(async (id) => {
        try {
          return await deps.seat(id);
        } catch {
          seatFailed = true;
          return null;
        }
      }),
    );
    if (seatFailed) deps.log("my_plans_load_failed");
    const seats = new Map<string, SeatStatus | null>(ids.map((id, i) => [id, loaded[i]]));
    // Results are final but no matches were recorded (the recording at the last swipe failed):
    // try again, so the plan keeps its matches once the session ends.
    for (const rec of records) {
      const seat = rec.participantId ? seats.get(rec.participantId) : null;
      if (rec.participantId && rec.matchIds === null && seat?.status === "results") deps.recordMatches(rec.participantId);
    }
    const rows = records.map((rec) => toPlanRow(rec, rec.participantId ? (seats.get(rec.participantId) ?? null) : null));
    return { kind: "signed_in", rows, notice: deps.notice === "google_failed" ? null : deps.notice };
  } catch {
    deps.log("my_plans_load_failed");
    return { kind: "load_failed" };
  }
}

export async function handleRemovePlan(
  deps: {
    available: boolean;
    auth: Pick<AuthPort, "getUser"> | null;
    remove(userId: string, planId: string): Promise<{ removed: boolean; live: boolean }>;
  },
  input: unknown,
): Promise<PlansActionState | { kind: "signed_out" }> {
  const parsed = PlansActionInputSchema.safeParse(input);
  if (!parsed.success || parsed.data.op !== "remove") return { kind: "failed" };
  if (!deps.available || deps.auth === null) return { kind: "signed_out" };
  const r = await check(deps.auth);
  if (r.kind === "unreachable") return { kind: "failed" };
  if (r.kind !== "user" || summariseAccount(r.user) === null) return { kind: "signed_out" };
  try {
    const res = await deps.remove(r.user.id, parsed.data.id);
    return res.removed ? { kind: "removed", live: res.live } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

export async function handleSaveRedeem(deps: {
  available: boolean;
  auth: Pick<AuthPort, "getUser"> | null;
  token: string | null;
  hash(token: string): string;
  redeem(codeHash: string, userId: string): Promise<{ result: "saved" | "already" | "invalid"; sessionId: string | null }>;
  recordMatches(sessionId: string): Promise<void>;
  log(e: LogEvent): void;
}): Promise<
  { kind: "no_code" | "unavailable" | "signed_out" | "unreachable" } | { kind: "done"; notice: SaveNotice }
> {
  if (deps.token === null) return { kind: "no_code" };
  if (!deps.available || deps.auth === null) return { kind: "unavailable" };
  const r = await check(deps.auth);
  if (r.kind === "unreachable") return { kind: "unreachable" };
  if (r.kind !== "user" || summariseAccount(r.user) === null) return { kind: "signed_out" };
  try {
    const res = await deps.redeem(deps.hash(deps.token), r.user.id);
    if (res.result === "invalid") return { kind: "done", notice: "plan_save_failed" };
    // Also on "already": an earlier recording may have failed, and recording again is a no-op once done.
    if (res.sessionId !== null) await deps.recordMatches(res.sessionId);
    return { kind: "done", notice: res.result === "already" ? "plan_already" : "plan_saved" };
  } catch {
    deps.log("my_plans_save_failed");
    return { kind: "done", notice: "plan_save_failed" };
  }
}
