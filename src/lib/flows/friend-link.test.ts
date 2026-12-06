import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LogEvent } from "@/lib/core/log-event";
import { handleFriendLink, loadFriendLink } from "./friend-link";

const CODE = "CODEabc123XY";
const UNTIL = "2027-01-02T10:00:00+00:00";

let log: ReturnType<typeof vi.fn<(e: LogEvent) => void>>;
let spies: ReturnType<typeof vi.spyOn>[];
const hash = vi.fn((c: string) => "HASH:" + c);
beforeEach(() => {
  log = vi.fn<(e: LogEvent) => void>();
  hash.mockClear();
  spies = (["warn", "error", "log"] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation(() => {}),
  );
});
afterEach(() => {
  for (const s of spies) expect(s).not.toHaveBeenCalled();
  const text = JSON.stringify(log.mock.calls);
  for (const bad of ["CODE", "HASH", "eat", "games", "Sam", "boom", "Error"])
    expect(text).not.toContain(bad);
  vi.restoreAllMocks();
});

describe("loadFriendLink", () => {
  it("open", async () => {
    const check = vi.fn(async () => true);
    expect(await loadFriendLink({ hash, check, log }, CODE)).toStrictEqual({
      kind: "open",
    });
    expect(check).toHaveBeenCalledWith("HASH:CODEabc123XY");
  });

  it("AT18 every dead code looks the same", async () => {
    for (const bad of ["abc", "", 123, "has space 12"]) {
      const check = vi.fn(async () => true);
      hash.mockClear();
      expect(await loadFriendLink({ hash, check, log }, bad)).toStrictEqual({
        kind: "gone",
      });
      expect(hash).not.toHaveBeenCalled();
      expect(check).not.toHaveBeenCalled();
    }
    const check = vi.fn(async () => false);
    expect(
      await loadFriendLink({ hash, check, log }, "Zq8Lm2Np4Rt6"),
    ).toStrictEqual({ kind: "gone" });
  });

  it("load failure", async () => {
    const check = vi.fn(async () => {
      throw new Error("boom CODEabc123XY");
    });
    expect(await loadFriendLink({ hash, check, log }, CODE)).toStrictEqual({
      kind: "failed",
    });
    expect(log.mock.calls.map((c) => c[0])).toEqual([
      "profile_link_load_failed",
    ]);
  });
});

const deps = () => ({
  hash,
  save: vi.fn<
    (
      h: string,
      i: readonly string[],
    ) => Promise<
      | { outcome: "saved"; until: string }
      | { outcome: "limited" }
      | { outcome: "gone" }
    >
  >(async () => ({ outcome: "saved", until: UNTIL })),
  remove: vi.fn<(h: string) => Promise<"removed" | "gone">>(
    async () => "removed",
  ),
  log,
});

describe("handleFriendLink save", () => {
  it("AT11 saves", async () => {
    const d = deps();
    expect(
      await handleFriendLink(d, {
        op: "save",
        code: CODE,
        interests: ["games", "eat"],
      }),
    ).toStrictEqual({
      kind: "saved",
      until: UNTIL,
    });
    expect(d.save).toHaveBeenCalledWith("HASH:CODEabc123XY", ["eat", "games"]);
  });

  it("AT13 refusals touch nothing", async () => {
    const cases: [unknown[], string][] = [
      [[], "pick_one"],
      [["eat", "games", "a", "b", "c", "d", "e"], "invalid"],
      [["eat", "eat"], "invalid"],
      [["bowling"], "invalid"],
    ];
    for (const [interests, kind] of cases) {
      const d = deps();
      hash.mockClear();
      expect(
        await handleFriendLink(d, { op: "save", code: CODE, interests }),
      ).toStrictEqual({ kind });
      expect(hash).not.toHaveBeenCalled();
      expect(d.save).not.toHaveBeenCalled();
    }
    const d = deps();
    expect(
      await handleFriendLink(d, { op: "save", code: "abc", interests: [] }),
    ).toStrictEqual({
      kind: "pick_one",
    });
    expect(log).not.toHaveBeenCalled();
  });

  it("AT14 limited", async () => {
    const d = deps();
    d.save.mockResolvedValue({ outcome: "limited" });
    expect(
      await handleFriendLink(d, { op: "save", code: CODE, interests: ["eat"] }),
    ).toStrictEqual({
      kind: "limited",
    });
  });

  it("AT18 gone is one shape", async () => {
    const d = deps();
    d.save.mockResolvedValue({ outcome: "gone" });
    expect(
      await handleFriendLink(d, { op: "save", code: CODE, interests: ["eat"] }),
    ).toStrictEqual({
      kind: "gone",
    });
    d.save.mockClear();
    expect(
      await handleFriendLink(d, {
        op: "save",
        code: "abc",
        interests: ["eat"],
      }),
    ).toStrictEqual({
      kind: "gone",
    });
    expect(d.save).not.toHaveBeenCalled();
  });

  it("AT23 save failure logs only the fixed name", async () => {
    const d = deps();
    d.save.mockRejectedValue(new Error("violates check … eat CODEabc123XY"));
    expect(
      await handleFriendLink(d, { op: "save", code: CODE, interests: ["eat"] }),
    ).toStrictEqual({
      kind: "failed",
    });
    expect(log.mock.calls.map((c) => c[0])).toEqual([
      "profile_link_save_failed",
    ]);
  });
});

describe("handleFriendLink remove", () => {
  it("AT15 removes", async () => {
    const d = deps();
    expect(
      await handleFriendLink(d, { op: "remove", code: CODE, interests: [] }),
    ).toStrictEqual({
      kind: "removed",
    });
    expect(d.remove).toHaveBeenCalledWith("HASH:CODEabc123XY");
    expect(d.save).not.toHaveBeenCalled();
  });

  it("AT18 gone", async () => {
    const d = deps();
    d.remove.mockResolvedValue("gone");
    expect(
      await handleFriendLink(d, { op: "remove", code: CODE, interests: [] }),
    ).toStrictEqual({ kind: "gone" });
    expect(
      await handleFriendLink(d, { op: "remove", code: "abc", interests: [] }),
    ).toStrictEqual({ kind: "gone" });
  });

  it("remove failure", async () => {
    const d = deps();
    d.remove.mockRejectedValue(new Error("boom"));
    expect(
      await handleFriendLink(d, { op: "remove", code: CODE, interests: [] }),
    ).toStrictEqual({
      kind: "failed",
    });
    expect(log.mock.calls.map((c) => c[0])).toEqual([
      "profile_link_save_failed",
    ]);
  });

  it("unknown op", async () => {
    const d = deps();
    expect(
      await handleFriendLink(d, { op: "delete", code: CODE, interests: [] }),
    ).toStrictEqual({
      kind: "failed",
    });
    expect(hash).not.toHaveBeenCalled();
    expect(d.save).not.toHaveBeenCalled();
    expect(d.remove).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
});
