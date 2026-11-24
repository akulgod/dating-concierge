import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import nextConfig from "../../../../next.config";
import { INTERESTS_PATH } from "@/lib/core/interests";

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), "utf8");
const actions = read("./actions.ts");
const loader = read("../../../lib/auth/interests.ts");
const dbSrc = read("../../../lib/db/accounts.ts");
const accountActions = read("../actions.ts");

function fnBody(src: string, name: string): string {
  const i = src.indexOf(`export async function ${name}(`);
  expect(i).toBeGreaterThan(-1);
  const next = src.indexOf("\nexport ", i + 1);
  return src.slice(i, next === -1 ? undefined : next);
}
const readFn = fnBody(dbSrc, "readAccountInterests");
const writeFn = fnBody(dbSrc, "writeAccountInterests");

describe("my interests: loader, action and data layer", () => {
  it("actions are async functions only", () => {
    expect(actions.startsWith('"use server"')).toBe(true);
    const exports = actions.split("\n").filter((l) => l.startsWith("export "));
    expect(exports).toHaveLength(1);
    expect(exports[0]).toMatch(/^export async function saveInterests\(/);
  });

  it("AT11: reads only the interest field", () => {
    expect(actions.split("formData.getAll(INTEREST_FIELD)").length - 1).toBe(1);
    for (const bad of ["formData.get(", "user_id", "userId", 'getAll("']) expect(actions).not.toContain(bad);
  });

  it("AT9: signed out redirects to the screen", () => {
    expect(actions).toMatch(/if \(r\.kind === "signed_out"\) redirect\(INTERESTS_PATH\);/);
    expect(actions.split("redirect(").length - 1).toBe(1);
    expect(actions).not.toContain("try {");
    expect(fnBody(actions, "saveInterests").trimEnd()).toMatch(/return r;\s*\}$/);
  });

  it("AT25: no console, no query", () => {
    for (const src of [actions, loader, readFn, writeFn]) {
      for (const bad of ["console.", "searchParams", "redirect(`", "logEvent(`"]) expect(src).not.toContain(bad);
    }
  });

  it("R22: fixed storage errors", () => {
    for (const body of [readFn, writeFn]) {
      expect(body).toContain('throw new Error("account_interests")');
      expect(body.split("new Error(").length - 1).toBe(1);
      expect(body).not.toContain("error.message");
    }
  });

  it("R4: the row is the caller's", () => {
    expect(readFn).toContain('.eq("user_id", userId)');
    expect(readFn).toContain(".maybeSingle()");
    expect(writeFn).toContain('rpc("set_account_interests", { p_user: userId, p_interests: [...ids] })');
  });

  it("R5/D5: the page loader honours the proxy", () => {
    expect(loader.startsWith('import "server-only"')).toBe(true);
    expect(loader).toContain("(await headers()).get(PROXY_CHECK_HEADER)");
    expect(loader).toContain("loadInterests({");
  });

  it("AT18: headers cover the screen", async () => {
    const rules = await nextConfig.headers!();
    const rule = rules.find((r) => r.source === "/account/:path*");
    expect(rule).toBeDefined();
    const cc = rule!.headers.find((h) => h.key === "Cache-Control")?.value ?? "";
    expect(cc).toContain("private");
    expect(cc).toContain("no-store");
    expect(INTERESTS_PATH.startsWith("/account/")).toBe(true);
    expect(INTERESTS_PATH.slice("/account/".length).split("/")).toHaveLength(1);
  });

  it("the existing account action list is unchanged", () => {
    expect(accountActions).not.toContain("saveInterests");
  });
});
