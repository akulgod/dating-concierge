import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

describe("create path mix-ins", () => {
  it("the action reads the sets from the form and imports no account or profile code", () => {
    const src = read("./actions.ts");
    expect(src).toContain("mixIn: formData.getAll(MIX_IN_FIELD)");
    expect(src).toContain('from "@/lib/core/mix-in"');
    for (const bad of ["core/profiles", "friends-plan", "@/lib/auth"]) expect(src).not.toContain(bad);
  });

  it("the insert stores the sets only when present", () => {
    expect(read("../lib/db/create-session.ts")).toContain("...(mixIns ? { mix_in: mixIns } : {})");
  });
});
