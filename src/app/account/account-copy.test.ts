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
      "Optional. Save things for next time. We keep your email and name, and a plan only when you save it.",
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
    for (const { f, s } of all()) for (const b of banned) expect(s.toLowerCase().replaceAll("another phone or browser", "").replaceAll("links or phone numbers", ""), `${f}: ${b}`).not.toContain(b);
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
    for (const t of ["Couldn't load your account right now. Please try again.", 'retryHref = "/account"', "href={retryHref}", "Try again"]) expect(u).toContain(t);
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

  it("AT31: account page strings", () => {
    const a = read("views/account-actions.tsx");
    for (const t of [
      "Sign out",
      "Sign out on all devices",
      "Delete account",
      "Delete your account?",
      "This permanently deletes your account and everything saved in it, and signs you out on every device. It can't be undone. Sessions you're in aren't affected.",
      "Keep my account",
      "Deleting…",
    ]) expect(a).toContain(t);
    const d = read("views/deleted.tsx");
    for (const t of [
      "Your account is deleted.",
      "We no longer have your email or name.",
      "The app may still be listed under third-party connections in your Google Account; you can remove it there.",
      "Back to start",
    ]) expect(d).toContain(t);
  });

  it("AT31/R32: the deleted confirmation is rendered by the page from the notice", () => {
    expect(read("page.tsx")).toMatch(/case "deleted":\s*return <DeletedView google=\{v\.google\} \/>;/);
    const d = read("views/deleted.tsx");
    expect(d).not.toContain('"use client"');
    expect(d).not.toMatch(/\bon[A-Z]/);
    const actions = read("actions.ts");
    const del = actions.slice(actions.indexOf("export async function deleteAccount"));
    expect(del.indexOf("await setDeletedNotice(google);")).toBeGreaterThan(-1);
    expect(del.indexOf("await setDeletedNotice(google);")).toBeLessThan(del.indexOf('return { kind: "deleted", google }'));
  });

  it("AT38: deletion failure copy", () => {
    expect(read("views/account-actions.tsx")).toContain("We couldn't delete your account. Nothing was removed. Please try again.");
  });

  it("AT25: no change of password, email or name", () => {
    for (const { f, s } of all())
      for (const b of ["change password", "new password", "update password", "change email", "edit name", "change name"])
        expect(s.toLowerCase().replaceAll("another phone or browser", "").replaceAll("links or phone numbers", ""), `${f}: ${b}`).not.toContain(b);
    for (const rel of ["views/account-actions.tsx", "views/signed-in.tsx"])
      for (const b of ["<input", "TextInput", "PasswordInput"]) expect(read(rel), `${rel}: ${b}`).not.toContain(b);
  });

  it("AT1/R1: My interests link", () => {
    expect(read("views/signed-in.tsx")).toContain(
      "<PrimaryLink href={INTERESTS_PATH} prefetch={false}>My interests</PrimaryLink>",
    );
  });

  it("AT36: keep my account posts nothing", () => {
    const a = read("views/account-actions.tsx");
    const i = a.indexOf("Keep my account");
    const before = a.slice(0, i);
    const between = a.slice(before.lastIndexOf("<form"), i);
    expect(between).toContain("</form>");
    expect(before.slice(before.lastIndexOf("<SecondaryButton"))).toContain("onClick");
  });

  it("rapid input: every account form is guarded by a ref", () => {
    const pf = read("views/password-form.tsx");
    expect(pf).toContain("const busy = useRef(false);");
    expect(pf).toContain("const guard = (e: FormEvent<HTMLFormElement>) => guardSubmit(busy, e);");
    expect(pf).toContain("<form action={formAction} onSubmit={guard}");
    expect(pf).toMatch(/if \(!pending\) busy\.current = false;/);
    const a = read("views/account-actions.tsx");
    expect(a).toContain("const busy = useRef(false);");
    expect(a).toContain("const guard = (e: FormEvent<HTMLFormElement>) => guardSubmit(busy, e);");
    const forms = a.match(/<form [^>]*>/g) ?? [];
    expect(forms.length).toBe(3);
    for (const f of forms) expect(f).toContain("onSubmit={guard}");
    expect(a).toMatch(/if \(!anyPending\) busy\.current = false;/);
  });

  it("Delete is disabled while a sign-out is pending, and a reopened confirmation drops the old failure", () => {
    const a = read("views/account-actions.tsx");
    expect(a).toMatch(/<DangerButton onClick=\{openConfirm\} disabled=\{outPending \|\| allPending\}>/);
    expect(a).toMatch(/const openConfirm = \(\) => \{\s*setDismissed\(delState\);\s*setConfirming\(true\);/);
    expect(a).toContain("{deleteFailureVisible(delState, dismissed) && (");
  });

  it("deleted view hides the rows", () => {
    expect(read("views/account-actions.tsx").split("{children}").length - 1).toBe(1);
  });

  it("AT33: restores reload", () => {
    const r = read("views/reload-on-restore.tsx");
    expect(r.startsWith('"use client"')).toBe(true);
    for (const t of ["pageshow", "persisted", "location.reload", "removeEventListener"]) expect(r).toContain(t);
    expect(read("views/signed-in.tsx")).toContain("<ReloadOnRestore />");
  });

  it("DangerButton follows the snapshot", () => {
    const ui = readFileSync(join(process.cwd(), "src/app/s/[code]/views/ui.tsx"), "utf8");
    expect(ui).toContain("export function DangerButton");
    const m = ui.match(/const dangerButton =\s*"([^"]*)"/);
    expect(m).not.toBeNull();
    expect(m![1]).toContain("border-danger");
    expect(m![1]).toContain("text-danger");
    expect(m![1]).toContain("border-2");
  });

  it("AT29a: sign-out failure copy", () => {
    const a = read("views/account-actions.tsx");
    const i = a.indexOf("Couldn't sign out. Please try again.");
    expect(i).toBeGreaterThan(-1);
    expect(a.indexOf("{children}")).toBeGreaterThan(-1);
    expect(a.indexOf("{children}")).toBeLessThan(i);
    expect(a.lastIndexOf("confirming", i)).toBeGreaterThan(-1);
  });
});
