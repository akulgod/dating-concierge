import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const route = readFileSync(join(ROOT, "src/app/account/plans/save/route.ts"), "utf8");

describe("my plans routes", () => {
  it("the save route finishes a save and lands on My Plans", () => {
    expect(route.match(/export (async )?(function|const) \w+/g)).toEqual(["export async function GET"]);
    expect(route).toContain("handleSaveRedeem(");
    const block = route.slice(route.indexOf('if (r.kind === "done")'));
    expect(route.split("clearSaveCookie()").length - 1).toBe(1);
    expect(route.split("setPlansNotice(r.notice)").length - 1).toBe(1);
    expect(block).toContain("clearSaveCookie()");
    expect(block).toContain("setPlansNotice(r.notice)");
    expect(route).toContain("status: 303");
    expect(route).toContain('"private, no-store"');
    expect(route).toContain('"no-referrer"');
    expect(route).toContain("new URL(PLANS_PATH, request.url)");
  });

  it("no code or id in the redirect", () => {
    expect(route).not.toContain("searchParams");
    expect(route).not.toMatch(/new URL\([^)]*"\?"/);
    expect(route).not.toContain("console.");
  });

  it("the save route reads the sign-in itself", () => {
    expect(route).toContain("authPort()");
    const proxy = readFileSync(join(ROOT, "src/proxy.ts"), "utf8");
    expect(proxy).not.toMatch(/matcher:[^\n]*plans\/save/);
  });
});
