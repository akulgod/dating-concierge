import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { NAV_ITEMS } from "@/lib/core/nav";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
type F = { path: string; text: string };
const isSource = (f: string) => /\.(ts|tsx|mjs|js|css)$/.test(f) && !/\.test\.tsx?$/.test(f);
function dir(d: string, except: string[] = []): F[] {
  return (readdirSync(join(ROOT, d), { recursive: true }) as string[])
    .filter((f) => isSource(f) && statSync(join(ROOT, d, f)).isFile() && !except.includes(f))
    .map((f) => ({ path: join(d, f), text: readFileSync(join(ROOT, d, f), "utf8") }));
}
const one = (p: string): F => ({ path: p, text: readFileSync(join(ROOT, p), "utf8") });
const hits = (list: F[], needles: string[], ci = false) =>
  list
    .filter((f) => needles.some((n) => (ci ? f.text.toLowerCase().includes(n.toLowerCase()) : f.text.includes(n))))
    .map((f) => f.path);

const S: F[] = [
  ...dir("src/app/s"),
  ...dir("src/app/setup"),
  ...dir("src/app/area-suggestions"),
  ...[
    "src/app/actions.ts",
    "src/app/page.tsx",
    "src/app/shell/landing-shell.tsx",
    "src/app/shell/column.ts",
    "src/app/create-form.tsx",
    "src/app/area-combobox.tsx",
    "src/app/use-area-suggestions.ts",
    "src/app/analytics.tsx",
    "src/app/layout.tsx",
    "src/lib/session-view.ts",
    "src/lib/participant.ts",
    "src/lib/ensure-pool.ts",
    "src/lib/ensure-participant-deck.ts",
    "src/lib/place-view-loader.ts",
    "src/lib/photo-gate.ts",
  ].map(one),
  ...dir("src/lib/flows", ["account.ts", "password-sign-in.ts", "interests.ts"]),
  ...dir("src/lib/db", ["accounts.ts", "client.ts"]),
  ...dir("src/lib/places"),
  ...dir("src/lib/llm"),
];

describe("accounts separation scans", () => {
  it("scans a non-trivial set of files", () => {
    expect(S.length).toBeGreaterThan(40);
  });
  it("AT4/R3: session code never reads the sign-in", () => {
    expect(
      hits(S, [
        "@/lib/auth", "@supabase/ssr", "flows/account", "flows/password-sign-in", "db/accounts",
        '"acct', "acct_notice", "ACCOUNT_COOKIE", "getUser(", "auth.admin",
      ]),
    ).toEqual([]);
  });
  it("AT2/R3: session code never names an account", () => {
    expect(hits(S, ["user_id", "auth_user", "auth.users", "accountId", "account_id"])).toEqual([]);
  });
  it("R37: no account data to OpenAI or Google Places", () => {
    expect(hits([...dir("src/lib/llm"), ...dir("src/lib/places")], ["@/lib/auth", "@/lib/core/account", "@/lib/flows/account"])).toEqual([]);
  });
  it("the landing page is static and reaches the account only through the nav", () => {
    const page = one("src/app/page.tsx");
    expect(page.text).toContain('<AppNav current="/" />');
    for (const n of ['href="/account"', ">Account<", "next/link", "Account"]) expect(page.text).not.toContain(n);
    expect(hits([page], ["next/headers", "cookies(", "@/lib/auth", '"use client"'])).toEqual([]);
    expect(NAV_ITEMS).toContainEqual(expect.objectContaining({ href: "/account", label: "My account" }));
    expect(one("src/app/shell/bottom-nav.tsx").text).toContain("prefetch={false}");
  });
  it("AT5: session screens don't know about accounts", () => {
    expect(hits(dir("src/app/s"), ["sign in", "signed in", "sign-in", "account"], true)).toEqual([]);
  });
  it("A2: one proxy, only for the account page and My interests", () => {
    expect(existsSync(join(ROOT, "src/middleware.ts"))).toBe(false);
    expect(one("src/proxy.ts").text).toMatch(/matcher:\s*\["\/account",\s*"\/account\/interests"\]/);
  });
  it("my-interests R16/AT19/AT20: session code never reads interests", () => {
    expect(
      hits(S, [
        "@/lib/core/interests", "flows/interests", "auth/interests", "account_interests", "set_account_interests",
        "readAccountInterests", "writeAccountInterests", "INTEREST_IDS", "INTERESTS_PATH", "/account/interests",
      ]),
    ).toEqual([]);
  });
  it("my-interests AT23: cleanup never names interests", () => {
    const text = readFileSync(join(ROOT, "scripts/db-cleanup.mjs"), "utf8");
    expect(text).not.toContain("account_interests");
    expect(text).not.toContain("set_account_interests");
  });
  it("account cookies never on a session path", () => {
    const all = dir("src");
    const allowed = ["src/lib/core/account.ts"];
    expect(hits(all.filter((f) => !allowed.includes(f.path)), ['path: "/account"'])).toEqual([]);
    expect(hits([...dir("src/lib/auth"), ...dir("src/app/account")], ['path: "/"'])).toEqual([]);
  });
});
