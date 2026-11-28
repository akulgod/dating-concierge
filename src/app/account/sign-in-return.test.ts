import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (rel: string) => readFileSync(join(root, "src/app/account", rel), "utf8");
function srcFiles(d: string): string[] {
  return readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? srcFiles(join(d, e.name)) : /\.tsx?$/.test(e.name) && !e.name.endsWith(".test.ts") ? [join(d, e.name)] : [],
  );
}

describe("sign-in returns", () => {
  it("password sign-in goes where the person was heading", () => {
    const s = read("actions.ts");
    const start = s.indexOf("export async function signInWithPassword");
    const body = s.slice(start, s.indexOf("export async function signOut("));
    expect(body).toContain("afterSignInPath({ pendingSave: await hasPendingSave(), next: formData.get(NEXT_FIELD) })");
    expect(body).not.toContain("redirect(ACCOUNT_PATH)");
    // Next fetches a Server Action's redirect target on the server, so the save route's cookies
    // would never reach the browser: the pending save goes back to the form, which loads it itself.
    const handoff = body.indexOf("if (to === SAVE_HANDOFF_PATH) return { failed: false, handoff: true };");
    expect(handoff).toBeGreaterThan(-1);
    expect(handoff).toBeLessThan(body.indexOf("redirect(to)"));
    expect(body.match(/redirect\(/g)).toHaveLength(1);
    const form = read("views/password-form.tsx");
    expect(form).toContain("if (state.handoff) window.location.assign(SAVE_HANDOFF_PATH);");
    expect(s.slice(s.indexOf("export async function signOut("))).toContain("redirect(ACCOUNT_PATH)");
  });

  it("Google start remembers the screen", () => {
    const s = read("google/route.ts");
    for (const t of ["parseNext(", "PROFILES_PATH", "NEXT_COOKIE", "NEXT_COOKIE_MAX_AGE_S", "accountCookieOptions(", "PLANS_PATH", "canonicalAccountUrl"]) expect(s).toContain(t);
  });

  it("the callback finishes the save or returns to the screen", () => {
    const s = read("google/callback/route.ts");
    for (const t of ["parseNext(", "PROFILES_PATH", "afterSignInPath(", "hasPendingSave()", "maxAge: 0"]) expect(s).toContain(t);
    expect(s).toContain("NEXT_COOKIE");
    expect(s.match(/searchParams\.get\(/g)).toHaveLength(1);
    expect(s).toContain('searchParams.get("code")');
  });

  it("hidden next field for My Plans and Friends & groups", () => {
    for (const f of ["views/google-button.tsx", "views/password-form.tsx"]) {
      const s = read(f);
      expect(s).toContain('name="next"');
      expect(s).not.toContain('value="plans"');
      expect(s).toContain('{next && <input type="hidden" name="next" value={next} />}');
    }
  });

  it("the extra line", () => {
    const s = read("views/signed-out.tsx");
    expect(s).toContain("{extra}");
    expect(s.match(/next=\{next\}/g)).toHaveLength(2);
    expect(s).not.toContain('value="plans"');
  });

  it("the old subtitle is gone everywhere", () => {
    for (const f of srcFiles(join(root, "src"))) expect(readFileSync(f, "utf8"), f).not.toContain("never link them to your sessions");
    expect(read("views/signed-out.tsx")).toContain("We keep your email and name, and a plan only when you save it.");
  });
});
