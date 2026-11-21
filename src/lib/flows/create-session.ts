import { isValidCode } from "@/lib/core/code";
import type { LogEvent } from "@/lib/core/log-event";
import { canCopyBounds, classifyArea } from "@/lib/core/place-search";
import { PLACE_ID_RE, type AreaCandidate, type Bounds } from "@/lib/core/places";
import { parseArea } from "@/lib/core/text-checks";
import type { PlacesResult } from "@/lib/places/google";
import { z } from "zod";

export type AreaToStore = { text: string; placeId: string; bounds: Bounds; boundsAt: Date };
export type StoredArea = { text: string; placeId: string; bounds: Bounds | null; boundsAt: Date | null };
export type CreateSessionDeps = {
  resolveArea(text: string): Promise<PlacesResult<AreaCandidate | null>>;
  resolveAreaById(placeId: string): Promise<PlacesResult<AreaCandidate>>;
  loadResultsSession(code: string): Promise<{ sessionId: string } | null>;
  getAreaForCopy(sessionId: string): Promise<StoredArea | null>;
  now(): Date;
  generateCode(): string;
  insertSession(row: { code: string; area: AreaToStore | null }): Promise<{ id: string } | "code_taken">;
  insertCreator(sessionId: string, tokenHash: string): Promise<void>;
  deleteSession(sessionId: string): Promise<void>;
  newToken(): { token: string; tokenHash: string };
  log(event: LogEvent): void;
};
export type CreateError = "area_empty" | "area_invalid" | "area_not_found" | "area_too_precise" | "failed";
export type CreateOutcome =
  | { ok: true; sessionId: string; code: string; token: string }
  | { ok: false; error: CreateError };

const FromCodeSchema = z.string().refine(isValidCode);
// The raw field: a string (or absent). parseArea then applies the area rules.
const PlaceIdSchema = z.string().regex(PLACE_ID_RE);
const AreaFieldSchema = z.string().max(500).nullish();

/**
 * Create a places session (real-places R1-R5, R32, R48). Resolves the typed area
 * once with Google, or on "Swipe again" copies the old session's area. Never logs
 * or throws the area text or any caught error.
 */
export async function handleCreateSession(
  deps: CreateSessionDeps,
  input: { area: unknown; fromCode: unknown; placeId?: unknown },
): Promise<CreateOutcome> {
  try {
    const now = deps.now();
    let area: AreaToStore | null = null;

    if (input.fromCode !== null && input.fromCode !== undefined) {
      const parsed = FromCodeSchema.safeParse(input.fromCode);
      if (!parsed.success) return { ok: false, error: "failed" };
      const old = await deps.loadResultsSession(parsed.data);
      if (!old) return { ok: false, error: "failed" };
      const stored = await deps.getAreaForCopy(old.sessionId);
      if (stored) {
        if (stored.bounds && canCopyBounds(stored.boundsAt, now)) {
          area = { text: stored.text, placeId: stored.placeId, bounds: stored.bounds, boundsAt: stored.boundsAt! };
        } else {
          const r = await deps.resolveArea(stored.text);
          if (!r.ok) {
            deps.log(r.reason === "no_key" ? "places_fallback:no_key" : "area_lookup_failed");
          } else {
            const c = classifyArea(r.value);
            if (c.kind === "ok") area = { text: stored.text, placeId: c.placeId, bounds: c.bounds, boundsAt: now };
            else deps.log(c.kind === "not_found" ? "area_unresolved" : "area_too_precise");
          }
        }
      }
    } else {
      // A missing field (formData.get -> null) counts as empty.
      const field = AreaFieldSchema.safeParse(input.area);
      if (!field.success) return { ok: false, error: "area_invalid" };
      const p = parseArea(field.data ?? "");
      if (!p.ok) return { ok: false, error: p.error === "empty" ? "area_empty" : "area_invalid" };
      // area-autocomplete R10/R11: a picked suggestion's ID is resolved first; any
      // lookup failure falls back to the text lookup below.
      let resolvedById = false;
      const id = PlaceIdSchema.safeParse(input.placeId);
      if (id.success) {
        const byId = await deps.resolveAreaById(id.data);
        if (byId.ok) {
          const c = classifyArea(byId.value);
          if (c.kind === "not_found") {
            deps.log("area_unresolved");
            return { ok: false, error: "area_not_found" };
          }
          if (c.kind === "too_precise") {
            deps.log("area_too_precise");
            return { ok: false, error: "area_too_precise" };
          }
          area = { text: p.area, placeId: c.placeId, bounds: c.bounds, boundsAt: now };
          resolvedById = true;
        } else if (byId.reason !== "no_key") {
          deps.log("area_id_lookup_failed");
        }
      }
      if (!resolvedById) {
        const r = await deps.resolveArea(p.area);
        if (!r.ok) {
          deps.log(r.reason === "no_key" ? "places_fallback:no_key" : "area_lookup_failed");
        } else {
          const c = classifyArea(r.value);
          if (c.kind === "not_found") {
            deps.log("area_unresolved");
            return { ok: false, error: "area_not_found" };
          }
          if (c.kind === "too_precise") {
            deps.log("area_too_precise");
            return { ok: false, error: "area_too_precise" };
          }
          area = { text: p.area, placeId: c.placeId, bounds: c.bounds, boundsAt: now };
        }
      }
    }

    let created: { id: string; code: string } | null = null;
    for (let attempt = 0; attempt < 3 && !created; attempt++) {
      const code = deps.generateCode();
      const result = await deps.insertSession({ code, area });
      if (result !== "code_taken") created = { id: result.id, code };
    }
    if (!created) {
      deps.log("session_create_failed");
      return { ok: false, error: "failed" };
    }

    const participant = deps.newToken();
    try {
      await deps.insertCreator(created.id, participant.tokenHash);
    } catch {
      await deps.deleteSession(created.id);
      deps.log("session_create_failed");
      return { ok: false, error: "failed" };
    }
    return { ok: true, sessionId: created.id, code: created.code, token: participant.token };
  } catch {
    deps.log("session_create_failed");
    return { ok: false, error: "failed" };
  }
}
