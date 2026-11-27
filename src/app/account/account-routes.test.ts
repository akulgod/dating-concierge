import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), "utf8");
const callback = read("./google/callback/route.ts");
const start = read("./google/route.ts");
const actions = read("./actions.ts");

function fnBody(src: string, name: string): string {
  const i = src.indexOf(`export async function ${name}(`);
  expect(i).toBeGreaterThan(-1);
  const next = src.indexOf("\nexport ", i + 1);
  return src.slice(i, next === -1 ? undefined : next);
}

describe("account routes, actions and headers", () => {
  it("callback reads only the code (AT14)", () => {
    expect(callback.split('searchParams.get("code")').length - 1).toBe(1);
    expect(callback.split("searchParams.").length - 1).toBe(1);
    for (const bad of ['"error"', "error_description", "request.url +", "console."]) {
      expect(callback).not.toContain(bad);
    }
    expect(callback).not.toMatch(/\.search\b/);
  });

  it("callback lands on /account with no query (R11)", () => {
    expect(callback).toContain("new URL(path, request.url)");
    expect(callback).not.toMatch(/["'`][^"'`\n]*\?[^"'`\n]*["'`]/);
  });

  it("logout CSRF: the callback passes whether a verifier cookie is present", () => {
    expect(callback).toContain("hasVerifier: request.cookies.getAll().some((c) => isVerifierCookie(c.name)");
  });

  it("AT13a: the callback writes nothing to our tables", () => {
    expect(callback).not.toContain("@/lib/db");
    expect(callback).not.toContain("deleteAuthUser");
  });

  it("AT29a/R42: a failed sign-out doesn't redirect", () => {
    for (const name of ["signOut", "signOutEverywhere"]) {
      const body = fnBody(actions, name);
      expect(body).toMatch(/if \(r\.ok\) \{\s*await clearNotice\(\);\s*redirect\(ACCOUNT_PATH\);\s*\}/);
      expect(body.split("redirect(").length - 1).toBe(1);
      expect(body).toContain('return { kind: "failed" };');
      expect(body).not.toContain("clearAccountCookies");
    }
  });

  it("start sends other hosts to the canonical account page before starting", () => {
    const i = start.indexOf('canonicalAccountUrl(request.url, env.siteUrl, next === "plans" ? PLANS_PATH : ACCOUNT_PATH)');
    expect(i).toBeGreaterThan(-1);
    expect(i).toBeLessThan(start.indexOf("handleGoogleStart({"));
  });

  it("the notice is cleared by a successful sign-in, sign-out and Google callback", () => {
    for (const name of ["signInWithPassword", "signOut", "signOutEverywhere"]) {
      const body = fnBody(actions, name);
      const ok = body.slice(body.indexOf("if (r.ok) {"));
      expect(ok.indexOf("await clearNotice();"), name).toBeGreaterThan(-1);
      expect(ok.indexOf("await clearNotice();"), name).toBeLessThan(ok.indexOf("redirect("));
    }
    expect(callback).toContain('if (r.kind === "signed_in") {\n      await clearNotice()');
  });

  it("start is POST-only", () => {
    expect(start).toMatch(/export async function POST\(/);
    expect(start).not.toMatch(/export (async )?(function|const) GET\b/);
  });

  it("private, no-store and no-referrer on both handlers", () => {
    for (const src of [start, callback]) {
      expect(src).toContain('"private, no-store"');
      expect(src).toContain('"no-referrer"');
    }
  });

  it("actions are async functions only", () => {
    expect(actions.startsWith('"use server"')).toBe(true);
    const exports = actions.match(/^export .*/gm) ?? [];
    expect(exports.length).toBe(4);
    for (const line of exports) expect(line).toMatch(/^export async function /);
  });

  it("AT23: actions never log or echo credentials", () => {
    expect(actions).not.toContain("console.");
    expect(actions.split('formData.get("email")').length - 1).toBe(1);
    const call = actions.slice(actions.indexOf("handlePasswordSignIn("), actions.indexOf("if (r.ok) {"));
    expect(call).toContain('formData.get("email")');
    const returns = (actions.match(/return \{[^}]*\}/g) ?? []).map((s) => s.replace(/\s+/g, " "));
    expect(returns.length).toBeGreaterThan(0);
    for (const r of returns) {
      expect(['return { failed: true }', 'return { failed: false, handoff: true }', 'return { kind: "failed" }', 'return { kind: "deleted", google }']).toContain(r);
    }
  });

  it("redirect is outside try", () => {
    expect(actions).not.toContain("try {");
  });

  it("AT33/R27: account headers", async () => {
    const rules = await nextConfig.headers!();
    for (const source of ["/account", "/account/:path*"]) {
      const rule = rules.find((r) => r.source === source);
      expect(rule, source).toBeDefined();
      const h = Object.fromEntries(rule!.headers.map((x) => [x.key, x.value]));
      expect(h["Cache-Control"]).toContain("no-store");
      expect(h["Cache-Control"]).toContain("private");
      expect(h["Referrer-Policy"]).toBe("same-origin");
    }
  });

  it("secret-key client only for deletion", () => {
    expect(read("../../lib/auth/server.ts")).not.toContain("@/lib/db/client");
    expect(actions).toMatch(/import \{[^}]*deleteAuthUser[^}]*\} from "@\/lib\/db\/accounts"/);
  });
});
