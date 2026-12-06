import { describe, expect, it } from "vitest";
import {
  PROFILES_PATH, PROFILE_INTEREST_IDS, PROFILE_LIMITS, normaliseProfileName, parseProfileInterests,
  parseProfileSave, profileLine, sortProfiles, splitProfiles, toProfileRow, type ProfileRow,
  askLine, friendItems, hasLinkRows, toAskRow,
} from "./profiles";

const ok = (s: unknown) => normaliseProfileName(s).ok;
const U = "11111111-1111-4111-8111-111111111111";
const row = (id: string, kind: "friend" | "group", name: string): ProfileRow => ({ id, kind, name, interests: ["eat"] });

describe("profiles", () => {
  it("fixed values", () => {
    expect(PROFILE_LIMITS).toEqual({ friend: 20, group: 10 });
    expect([...PROFILE_INTEREST_IDS]).toEqual(["eat", "drinks", "coffee", "games", "parks", "museums"]);
    expect(PROFILES_PATH).toBe("/account/profiles");
  });
  it("normalises spaces", () => {
    expect(normaliseProfileName("  Sam   Lee  ")).toEqual({ ok: true, name: "Sam Lee", key: "sam lee" });
  });
  it("length bounds", () => {
    expect(ok("a".repeat(30))).toBe(true);
    expect(ok("a".repeat(31))).toBe(false);
    expect(ok("")).toBe(false);
    expect(ok("     ")).toBe(false);
    expect(ok("🎳".repeat(30))).toBe(true);
    expect(ok("🎳".repeat(31))).toBe(false);
    expect(ok("a".repeat(201))).toBe(false);
    for (const v of [null, 5, {}]) expect(ok(v)).toBe(false);
  });
  it("refuses contact-like and markup", () => {
    for (const s of ["sam@x.io", "www.sam", "HTTP sam", "Sam 0712345", "<b>Sam</b>", "Sam\tLee", "Sam\nLee",
      "Sam\u2028Lee", "Sam\u2029Lee", "Sam ٠١٢٣٤٥٦"]) {
      expect(ok(s), s).toBe(false);
    }
  });
  it("needs a visible character: Unicode spaces collapse and format characters drop", () => {
    for (const s of ["\u00A0", "\u3000\u2003", "\u200B", "\u200B \u00A0\uFEFF", "\u2060"]) expect(ok(s), s).toBe(false);
    expect(normaliseProfileName("\u00A0Sam\u3000\u3000Lee\u200B ")).toEqual({ ok: true, name: "Sam Lee", key: "sam lee" });
    expect(normaliseProfileName("ww\u200Bw.sam").ok).toBe(false);
  });
  it("accepts scripts and emoji", () => {
    for (const s of ["Sam 071234", "Zoë", "李雷", "Sam & Jo", "Mia 🎳", "O'Brien-Smith.", "Sam!"]) expect(ok(s), s).toBe(true);
    const r = normaliseProfileName("Zoë");
    expect(r.ok && r.name).toBe("Zoë");
  });
  it("keys ignore case", () => {
    const k = (s: string) => { const r = normaliseProfileName(s); return r.ok ? r.key : null; };
    expect(k("Sam")).toBe(k("sam"));
    expect(k("ZOË")).toBe(k("zoë"));
  });
  it("interests", () => {
    expect(parseProfileInterests([])).toBe("missing");
    expect(parseProfileInterests(["eat", "games"])).toEqual(["eat", "games"]);
    expect(parseProfileInterests(["games", "eat"])).toEqual(["eat", "games"]);
    expect(parseProfileInterests(["eat", "eat"])).toBeNull();
    expect(parseProfileInterests(["bowling"])).toBeNull();
    expect(parseProfileInterests(["eat", "drinks", "coffee", "games", "parks", "museums", "eat"])).toBeNull();
    expect(parseProfileInterests([1])).toBeNull();
  });
  it("parseProfileSave create", () => {
    const want = { op: "create", kind: "friend", name: "Sam", key: "sam", interests: ["eat"] };
    expect(parseProfileSave({ id: "", kind: "friend", name: " Sam ", interests: ["eat"] })).toEqual(want);
    expect(parseProfileSave({ id: null, kind: "friend", name: " Sam ", interests: ["eat"] })).toEqual(want);
  });
  it("parseProfileSave update", () => {
    expect(parseProfileSave({ id: U, kind: null, name: "Sam", interests: ["eat"] }))
      .toEqual({ op: "update", id: U, name: "Sam", key: "sam", interests: ["eat"] });
  });
  it("parseProfileSave refusals", () => {
    expect(parseProfileSave({ id: null, kind: "family", name: "Sam", interests: ["eat"] })).toEqual({ error: "invalid" });
    expect(parseProfileSave({ id: "not-a-uuid", kind: "friend", name: "Sam", interests: ["eat"] })).toEqual({ error: "invalid" });
    expect(parseProfileSave({ id: "", kind: "friend", name: "<b>", interests: ["eat"] })).toEqual({ error: "name_invalid" });
    expect(parseProfileSave({ id: "", kind: "friend", name: "Sam", interests: [] })).toEqual({ error: "interests_missing" });
    expect(parseProfileSave({ id: "", kind: "friend", name: "Sam", interests: ["bowling"] })).toEqual({ error: "invalid" });
    expect(parseProfileSave({ id: "", kind: "friend", name: "<b>", interests: [] })).toEqual({ error: "name_invalid" });
  });
  it("sorts case-insensitively", () => {
    const names = sortProfiles([row("1", "friend", "zoe"), row("2", "friend", "Alex"), row("3", "friend", "mia")]).map((r) => r.name);
    expect(names).toEqual(["Alex", "mia", "zoe"]);
    const a = sortProfiles([row("2", "group", "sam"), row("1", "friend", "Sam")]);
    const b = sortProfiles([row("1", "friend", "Sam"), row("2", "group", "sam")]);
    expect(a).toEqual(b);
  });
  it("split", () => {
    const s = splitProfiles([row("1", "group", "b"), row("2", "friend", "z"), row("3", "friend", "A"), row("4", "group", "a")]);
    expect(s.friends.map((r) => r.name)).toEqual(["A", "z"]);
    expect(s.groups.map((r) => r.name)).toEqual(["a", "b"]);
  });
  it("row line", () => {
    expect(profileLine({ name: "Sam", interests: ["games", "eat"] })).toBe("Sam · Eat, Games");
    expect(profileLine({ name: "Climbing crew", interests: ["parks"] })).toBe("Climbing crew · Parks");
  });
  it("toProfileRow", () => {
    const good = { id: "x", kind: "friend", name: "Sam", interests: ["eat"] };
    expect(toProfileRow(good)).toEqual(good);
    expect(toProfileRow({ ...good, kind: "x" })).toBeNull();
    expect(toProfileRow({ ...good, interests: ["eat", "bowling"] })?.interests).toEqual(["eat"]);
    expect(toProfileRow({ ...good, interests: ["bowling"] })).toBeNull();
    expect(toProfileRow(null)).toBeNull();
    expect(toProfileRow("x")).toBeNull();
  });
});

describe("link rows", () => {
  const holder = { id: "a", kind: "friend", name: "Sam", interests: ["eat"], source: "holder", link_valid: false, updated_at: "2026-12-01" };

  it("toProfileRow keeps holder rows as before", () => {
    expect(toProfileRow(holder)).toStrictEqual({ id: "a", kind: "friend", name: "Sam", interests: ["eat"] });
    const { source: _s, ...noSource } = holder;
    void _s;
    expect(toProfileRow(noSource)).toStrictEqual({ id: "a", kind: "friend", name: "Sam", interests: ["eat"] });
  });

  it("AT5 toProfileRow marks link-filled rows", () => {
    const raw = { id: "a", kind: "friend", name: "Sam", interests: ["games", "eat"], source: "link", link_valid: true };
    expect(toProfileRow(raw)).toStrictEqual({ id: "a", kind: "friend", name: "Sam", interests: ["eat", "games"], link: { valid: true } });
    const { link_valid: _l, ...noValid } = raw;
    void _l;
    expect(toProfileRow(noValid)).toMatchObject({ link: { valid: false } });
  });

  it("toProfileRow drops waiting, unknown-source and link groups", () => {
    expect(toProfileRow({ id: "a", kind: "friend", name: "Sam", interests: null, source: "link" })).toBeNull();
    expect(toProfileRow({ ...holder, source: "x" })).toBeNull();
    expect(toProfileRow({ ...holder, source: "link", kind: "group" })).toBeNull();
  });

  it("AT4 toAskRow", () => {
    const ask = { id: "a", kind: "friend", name: "Sam", interests: null, source: "link", link_valid: true };
    expect(toAskRow(ask)).toStrictEqual({ id: "a", name: "Sam", linkValid: true });
    expect(toAskRow({ ...ask, interests: [] })).not.toBeNull();
    expect(toAskRow({ ...ask, interests: ["eat"] })).toBeNull();
    expect(toAskRow(holder)).toBeNull();
    expect(toAskRow({ ...ask, kind: "group" })).toBeNull();
  });

  it("AT8 rows never carry timestamps", () => {
    const stamps = { created_at: "2026-12-01", updated_at: "2026-12-01", expires_at: "2026-12-31" };
    const p = toProfileRow({ id: "a", kind: "friend", name: "Sam", interests: ["eat"], source: "link", ...stamps });
    const k = toAskRow({ id: "b", kind: "friend", name: "Bo", interests: null, source: "link", ...stamps });
    expect(JSON.stringify(p)).not.toContain('"20');
    expect(JSON.stringify(k)).not.toContain('"20');
  });

  it("friendItems merges in name order", () => {
    const p = (name: string): ProfileRow => ({ id: `p-${name}`, kind: "friend", name, interests: ["eat"] });
    const a = (name: string) => ({ id: `a-${name}`, name, linkValid: true });
    const items = friendItems([p("zoe"), p("Alex")], [a("bea"), a("Mia")]);
    expect(items.map((i) => [i.row.name, i.type])).toEqual([
      ["Alex", "profile"],
      ["bea", "ask"],
      ["Mia", "ask"],
      ["zoe", "profile"],
    ]);
  });

  it("AT9 hasLinkRows", () => {
    const p: ProfileRow = { id: "a", kind: "friend", name: "Sam", interests: ["eat"] };
    expect(hasLinkRows([], [])).toBe(false);
    expect(hasLinkRows([p], [])).toBe(false);
    expect(hasLinkRows([], [{ id: "b", name: "Bo", linkValid: true }])).toBe(true);
    expect(hasLinkRows([{ ...p, link: { valid: false } }], [])).toBe(true);
  });

  it("lines", () => {
    expect(askLine({ name: "Sam" })).toBe("Sam · Waiting for their answers");
    expect(profileLine({ name: "Sam", interests: ["eat", "games"], link: { valid: false } })).toBe(
      "Sam · Eat, Games · Filled in by them",
    );
  });
});
