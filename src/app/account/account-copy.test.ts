import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = join(process.cwd(), "src/app/account");
const read = (rel: string) => readFileSync(join(dir, rel), "utf8");
function tsxFiles(d: string): string[] {
  return readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? tsxFiles(join(d, e.name)) : /\.tsx?$/.test(e.name) && !e.name.endsWith(".test.ts") ? [join(d, e.name)] : [],
  );
}
const all = () => tsxFiles(dir).map((f) => ({ f, s: readFileSync(f, "utf8") }));

describe("account copy", () => {
  it("AT6: signed-out copy", () => {
    const so = read("views/signed-out.tsx");
    for (const t of [
      "Your account",
      "Optional. Save things for next time. We keep your email and name, nothing else, and never link them to your sessions.",
      "Sign-in didn't work. Please try again.",
      ">or<",
      "Forgot your password? Ask the person who set up your account.",
    ]) expect(so).toContain(t);
    expect(so).toContain("<BackToStart />");
    expect(read("views/back-link.tsx")).toContain("Back to start");
    expect(read("views/google-button.tsx")).toContain("Continue with Google");
    const pf = read("views/password-form.tsx");
    for (const t of ['label="Email"', 'label="Password"', "Sign in", "Signing in…", "That email and password didn't work."]) expect(pf).toContain(t);
  });

  it("AT6/AT24: no other method or flow", () => {
    const banned = ["sign up", "sign-up", "signup", "create account", "register", "magic link", "one-time", "otp", "reset password", "forgot password?</", "phone", "apple", "passkey"];
    for (const { f, s } of all()) for (const b of banned) expect(s.toLowerCase(), `${f}: ${b}`).not.toContain(b);
  });

  it("AT20: the password form posts through the action", () => {
    const pf = read("views/password-form.tsx");
    expect(pf.startsWith('"use client"')).toBe(true);
    expect(pf).toContain("action={formAction}");
    for (const b of ["method=", 'action="', "GET", "searchParams"]) expect(pf).not.toContain(b);
  });

  it("AT20: credentials never in a URL", () => {
    for (const { f, s } of all()) for (const b of ["?email", "&email", "?password", "password="]) expect(s, `${f}: ${b}`).not.toContain(b);
  });

  it("password field is type password", () => {
    const tf = readFileSync(join(process.cwd(), "src/app/s/[code]/views/text-field.tsx"), "utf8");
    const i = tf.indexOf("export function PasswordInput");
    expect(i).toBeGreaterThan(-1);
    expect(tf.slice(i)).toContain('type="password"');
    const pf = read("views/password-form.tsx");
    expect(pf).toContain("<PasswordInput key={resetKey}");
  });

  it("AT16: no photo", () => {
    const si = read("views/signed-in.tsx");
    for (const b of ["<img", "avatar", "picture"]) expect(si).not.toContain(b);
    for (const t of [
      "Email",
      "Name",
      "Account created",
      "No name",
      "Your email and name come from Google. Change them there, and we'll update them next time you sign in with Google.",
      "Your password was set by the person who set up your account. Ask them if you need it reset.",
    ]) expect(si).toContain(t);
  });

  it("couldn't check: copy and retry", () => {
    const u = read("views/unreachable.tsx");
    for (const t of ["Couldn't load your account right now. Please try again.", 'href="/account"', "Try again"]) expect(u).toContain(t);
    for (const b of ["<form", "GoogleButton", "PasswordForm", "cookies", "setNotice"]) expect(u).not.toContain(b);
    expect(read("page.tsx")).toContain('"unreachable"');
  });

  it("AT45: preview copy", () => {
    const u = read("views/unavailable.tsx");
    expect(u).toContain("Sign-in isn't available on preview builds.");
    expect(u).not.toContain("<form");
    expect(u).not.toContain("Button");
  });

  it("Google button is a plain POST form", () => {
    const g = read("views/google-button.tsx");
    expect(g).toContain('action="/account/google"');
    expect(g).toContain('method="post"');
    expect(g).not.toMatch(/\bon[A-Z]/);
  });

  it("logo is self-hosted and unmodified", () => {
    const g = read("views/google-button.tsx");
    expect(g).toContain("/google/");
    expect(g).not.toContain("http");
    const readme = readFileSync(join(process.cwd(), ".claude/features/design-system/reference/assets/google/README.md"), "utf8");
    const files = readdirSync(join(process.cwd(), "public/google"));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const sha = createHash("sha256").update(readFileSync(join(process.cwd(), "public/google", f))).digest("hex");
      expect(readme).toContain(`\`${f}\``);
      expect(readme).toContain(sha);
    }
  });
});
