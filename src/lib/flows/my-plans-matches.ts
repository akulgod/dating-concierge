import { z } from "zod";
import type { LogEvent } from "@/lib/core/log-event";
import { summariseAccount } from "@/lib/core/account";
import type { SavedPlanRecord } from "@/lib/core/my-plans";
import type { PlaceDetails } from "@/lib/core/places";
import { toPlaceView, type PlaceView } from "@/lib/core/place-view";
import type { DeckActivity } from "@/lib/db/swipes";
import type { AuthPort } from "./account";

export type MatchItem =
  | { kind: "activity"; activity: DeckActivity }
  | { kind: "place"; index: number; view: PlaceView };
export type MatchesResult =
  | { kind: "ok"; items: MatchItem[] }
  | { kind: "ok_one"; item: MatchItem }
  | { kind: "limited" }
  | { kind: "failed" }
  | { kind: "signed_out" };

export type MatchesDeps = {
  available: boolean;
  auth: Pick<AuthPort, "getUser"> | null;
  getPlan(userId: string, planId: string): Promise<SavedPlanRecord | null>;
  seatLive(participantId: string): Promise<boolean>;
  beginRequest(userId: string): Promise<boolean>;
  activities(ids: string[]): Promise<DeckActivity[]>;
  details(placeId: string): Promise<PlaceDetails | null>;
  log(e: LogEvent): void;
};

const PlanIdSchema = z.uuid();
const IndexSchema = z.number().int().min(0).max(29);
const FAILED: MatchesResult = { kind: "failed" };

async function run(deps: MatchesDeps, planId: unknown, index: number | null): Promise<MatchesResult> {
  try {
    const id = PlanIdSchema.safeParse(planId);
    if (!id.success) return FAILED;
    if (!deps.available || deps.auth === null) return { kind: "signed_out" };
    let check;
    try {
      check = await deps.auth.getUser();
    } catch {
      return FAILED;
    }
    if (check.kind === "unreachable") return FAILED;
    if (check.kind !== "user" || summariseAccount(check.user) === null) return { kind: "signed_out" };
    const userId = check.user.id;

    const plan = await deps.getPlan(userId, id.data);
    if (plan === null) return FAILED;
    if (plan.participantId !== null && (await deps.seatLive(plan.participantId))) return FAILED;
    const ids = plan.matchIds;
    if (ids === null || ids.length === 0) return FAILED;

    if (plan.matchSource === "catalogue") {
      if (index !== null) return FAILED;
      const acts = await deps.activities(ids);
      return { kind: "ok", items: acts.map((a) => ({ kind: "activity", activity: a })) };
    }
    if (plan.matchSource !== "places" || plan.matchKinds === null) return FAILED;
    const kinds = plan.matchKinds;
    if (index !== null && index >= ids.length) return FAILED;
    if (!(await deps.beginRequest(userId))) return { kind: "limited" };

    const wanted = index === null ? ids.map((_, i) => i) : [index];
    const items = await Promise.all(
      wanted.map(async (i): Promise<MatchItem> => {
        const d = await deps.details(ids[i]);
        const view = toPlaceView(
          { id: `${plan.id}:${i}`, placeId: ids[i], kind: kinds[i] },
          d,
          { photo: "none", photoUrl: () => null },
        );
        if (view.status === "unavailable") deps.log("my_plans_matches_failed");
        return { kind: "place", index: i, view };
      }),
    );
    return index === null ? { kind: "ok", items } : { kind: "ok_one", item: items[0] };
  } catch {
    return FAILED;
  }
}

export function handleShowMatches(deps: MatchesDeps, planId: unknown): Promise<MatchesResult> {
  return run(deps, planId, null);
}

export async function handleRetryMatch(deps: MatchesDeps, planId: unknown, index: unknown): Promise<MatchesResult> {
  const i = IndexSchema.safeParse(index);
  if (!i.success) return FAILED;
  return run(deps, planId, i.data);
}
