import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import nextConfig from "../../../../next.config";
import { PROFILES_PATH } from "@/lib/core/profiles";

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), "utf8");
const actions = read("./actions.ts");
const page = read("./page.tsx");
const loader = read("../../../lib/auth/profiles.ts");
const dbSrc = read("../../../lib/db/profiles.ts");
const flows = read("../../../lib/flows/profiles.ts");

function fnBody(src: string, name: string): string {
  const i = src.indexOf(`export async function ${name}(`);
  expect(i).toBeGreaterThan(-1);
  const next = src.indexOf("\nexport ", i + 1);
  return src.slice(i, next === -1 ? undefined : next);
}
const count = (src: string, needle: string): number => src.split(needle).length - 1;

describe("friends and groups: loader, actions and data layer", () => {
  it("actions are two async functions only", () => {
    expect(actions.startsWith('"use server"')).toBe(true);
    const exports = actions.split("\n").filter((l) => l.startsWith("export "));
    expect(exports).toHaveLength(2);
    expect(exports[0]).toMatch(/^export async function saveProfile\(/);
    expect(exports[1]).toMatch(/^export async function deleteProfile\(/);
  });

  it("reads only the profile fields", () => {
    const save = fnBody(actions, "saveProfile");
    for (const f of ["id", "kind", "name"]) expect(save).toContain(`formData.get(PROFILE_FIELDS.${f})`);
    expect(save).toContain("formData.getAll(PROFILE_FIELDS.interest)");
    for (const bad of ["user_id", "userId", 'formData.get("', 'getAll("']) expect(actions).not.toContain(bad);
  });

  it("signed out redirects to the screen", () => {
    for (const name of ["saveProfile", "deleteProfile"]) {
      expect(fnBody(actions, name)).toContain('if (r.kind === "signed_out") redirect(PROFILES_PATH);');
    }
    expect(count(actions, "redirect(")).toBe(2);
    expect(actions).not.toContain("try {");
  });

  it("no console, no query", () => {
    for (const src of [actions, page, loader, dbSrc, flows]) {
      for (const bad of ["console.", "searchParams", "redirect(`", "logEvent(`"]) expect(src).not.toContain(bad);
    }
  });

  it("fixed storage errors", () => {
    const errors = dbSrc.match(/new Error\([^)]*\)/g) ?? [];
    expect(errors.length).toBeGreaterThan(0);
    for (const e of errors) expect(e).toBe('new Error("account_profiles")');
    expect(dbSrc).not.toContain("error.message");
    expect(dbSrc).not.toContain('select("*")');
  });

  it("every query is the caller's", () => {
    expect(count(dbSrc, '.eq("user_id", userId)')).toBeGreaterThanOrEqual(count(dbSrc, '.from("account_profiles")'));
    expect(count(dbSrc, "p_user: userId")).toBe(2);
    expect(count(dbSrc, "rpc(")).toBe(2);
    const selects = dbSrc.match(/\.select\("[^"]*"\)/g) ?? [];
    expect(selects).toContain('.select("id, kind, name, interests")');
    expect(dbSrc).not.toMatch(/select\([^)]*name_key/);
  });

  it("the loader honours the proxy", () => {
    expect(loader.startsWith('import "server-only"')).toBe(true);
    expect(loader).toContain("(await headers()).get(PROXY_CHECK_HEADER)");
    expect(loader).toContain("loadProfiles({");
  });

  it("headers cover the screen", async () => {
    const rules = await nextConfig.headers!();
    const rule = rules.find((r) => r.source === "/account/:path*");
    expect(rule).toBeDefined();
    const cc = rule!.headers.find((h) => h.key === "Cache-Control")?.value ?? "";
    expect(cc).toContain("private");
    expect(cc).toContain("no-store");
    expect(PROFILES_PATH.startsWith("/account/")).toBe(true);
    expect(PROFILES_PATH.slice("/account/".length).split("/")).toHaveLength(1);
  });
});
