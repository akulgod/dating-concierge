import { z } from "zod";
import { PLACES_CHIP_IDS, chipLabel, type PlacesChipId } from "./places";
import { hasControlChars, isContactLike } from "./text-checks";

export { PROFILES_PATH } from "./my-plans";

export const PROFILE_KINDS = ["friend", "group"] as const;
export type ProfileKind = (typeof PROFILE_KINDS)[number];
// Must equal the limits in the SQL save function.
export const PROFILE_LIMITS = { friend: 20, group: 10 } as const;
export const PROFILE_NAME_MAX = 30;
export const PROFILE_INTEREST_IDS = PLACES_CHIP_IDS;
export const PROFILE_FIELDS = { id: "id", kind: "kind", name: "name", interest: "interest" } as const;

export const nameKey = (name: string): string => name.toLowerCase();

export type NameParse = { ok: true; name: string; key: string } | { ok: false };

// Invisible format characters are dropped, and any run of Unicode spaces becomes one plain space,
// so a name always has a visible character. Tabs, newlines, line and paragraph separators and
// angle brackets are refused; every other printable character is allowed. Contact-like text is
// refused so a name can't hold an address or number. The SQL profile_name_ok mirrors this.
export function normaliseProfileName(raw: unknown): NameParse {
  if (typeof raw !== "string" || raw.length > 200) return { ok: false };
  let s = raw.normalize("NFC").replace(/\p{Cf}/gu, "");
  if (hasControlChars(s) || /[\p{Cc}\u2028\u2029<>]/u.test(s) || isContactLike(s)) return { ok: false };
  s = s.replace(/[\s\p{Z}]+/gu, " ").replace(/^ | $/g, "");
  const length = [...s].length;
  if (length < 1 || length > PROFILE_NAME_MAX) return { ok: false };
  return { ok: true, name: s, key: nameKey(s) };
}

export function parseProfileInterests(values: unknown[]): PlacesChipId[] | "missing" | null {
  if (values.length === 0) return "missing";
  if (values.length > PROFILE_INTEREST_IDS.length) return null;
  const known = PROFILE_INTEREST_IDS as readonly unknown[];
  for (const v of values) if (typeof v !== "string" || !known.includes(v)) return null;
  if (new Set(values).size !== values.length) return null;
  return PROFILE_INTEREST_IDS.filter((id) => values.includes(id));
}

export type ParsedProfileSave =
  | { op: "create"; kind: ProfileKind; name: string; key: string; interests: PlacesChipId[] }
  | { op: "update"; id: string; name: string; key: string; interests: PlacesChipId[] };

const isKind = (v: unknown): v is ProfileKind => (PROFILE_KINDS as readonly unknown[]).includes(v);

export function parseProfileSave(input: {
  id: unknown;
  kind: unknown;
  name: unknown;
  interests: unknown[];
}): ParsedProfileSave | { error: "name_invalid" | "interests_missing" | "invalid" } {
  const creating = (input.id === null || input.id === "") && isKind(input.kind);
  const id = z.uuid().safeParse(input.id);
  if (!creating && !id.success) return { error: "invalid" };
  const name = normaliseProfileName(input.name);
  if (!name.ok) return { error: "name_invalid" };
  const interests = parseProfileInterests(input.interests);
  if (interests === "missing") return { error: "interests_missing" };
  if (interests === null) return { error: "invalid" };
  if (creating) {
    return { op: "create", kind: input.kind as ProfileKind, name: name.name, key: name.key, interests };
  }
  return { op: "update", id: (id as { data: string }).data, name: name.name, key: name.key, interests };
}

export type ProfileRow = {
  id: string;
  kind: ProfileKind;
  name: string;
  interests: PlacesChipId[];
  link?: { valid: boolean };
};
export type AskRow = { id: string; name: string; linkValid: boolean };

const chosenInterests = (v: unknown): PlacesChipId[] =>
  Array.isArray(v) ? PROFILE_INTEREST_IDS.filter((id) => (v as unknown[]).includes(id)) : [];

export function toProfileRow(raw: unknown): ProfileRow | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !isKind(r.kind) || typeof r.name !== "string" || !Array.isArray(r.interests)) {
    return null;
  }
  const fromLink = r.source === "link";
  if (r.source !== undefined && r.source !== null && r.source !== "holder" && !fromLink) return null;
  if (fromLink && r.kind !== "friend") return null;
  const interests = chosenInterests(r.interests);
  if (interests.length === 0) return null;
  const row: ProfileRow = { id: r.id, kind: r.kind, name: r.name, interests };
  if (fromLink) row.link = { valid: r.link_valid === true };
  return row;
}

export function toAskRow(raw: unknown): AskRow | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.source !== "link" || r.kind !== "friend" || typeof r.id !== "string" || typeof r.name !== "string") return null;
  if (r.interests !== null && r.interests !== undefined && !Array.isArray(r.interests)) return null;
  if (chosenInterests(r.interests).length > 0) return null;
  return { id: r.id, name: r.name, linkValid: r.link_valid === true };
}

const byName = (a: { id: string; name: string }, b: { id: string; name: string }): number => {
  const c = a.name.toLowerCase().localeCompare(b.name.toLowerCase(), "en");
  if (c !== 0) return c;
  if (a.name !== b.name) return a.name < b.name ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};

export function sortProfiles(rows: readonly ProfileRow[]): ProfileRow[] {
  return [...rows].sort(byName);
}

export type FriendItem = { type: "profile"; row: ProfileRow } | { type: "ask"; row: AskRow };

export function friendItems(friends: readonly ProfileRow[], asks: readonly AskRow[]): FriendItem[] {
  const items: FriendItem[] = [
    ...friends.map((row): FriendItem => ({ type: "profile", row })),
    ...asks.map((row): FriendItem => ({ type: "ask", row })),
  ];
  return items.sort((a, b) => byName(a.row, b.row));
}

export const hasLinkRows = (profiles: readonly ProfileRow[], asks: readonly AskRow[]): boolean =>
  asks.length > 0 || profiles.some((p) => p.link !== undefined);

export function splitProfiles(rows: readonly ProfileRow[]): { friends: ProfileRow[]; groups: ProfileRow[] } {
  return {
    friends: sortProfiles(rows.filter((r) => r.kind === "friend")),
    groups: sortProfiles(rows.filter((r) => r.kind === "group")),
  };
}

export const interestLabels = (ids: readonly PlacesChipId[]): string =>
  PROFILE_INTEREST_IDS.filter((id) => ids.includes(id)).map(chipLabel).join(", ");

export const profileLine = (p: Pick<ProfileRow, "name" | "interests" | "link">): string =>
  `${p.name} · ${interestLabels(p.interests)}${p.link ? " · Filled in by them" : ""}`;

export const askLine = (a: Pick<AskRow, "name">): string => `${a.name} · Waiting for their answers`;

export type ProfileActionState =
  | { kind: "idle" }
  | { kind: "saved" }
  | { kind: "deleted" }
  | { kind: "name_invalid" }
  | { kind: "name_taken" }
  | { kind: "interests_missing" }
  | { kind: "limit" }
  | { kind: "not_found" }
  | { kind: "failed" };
export const PROFILE_IDLE: ProfileActionState = { kind: "idle" };
