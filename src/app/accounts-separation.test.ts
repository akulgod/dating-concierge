import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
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
    "src/app/screen-column.ts",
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
  ...dir("src/lib/flows", ["account.ts", "password-sign-in.ts", "interests.ts", "profiles.ts", "profile-links.ts", "friend-link.ts"]).filter(
    (f) => !basename(f.path).startsWith("my-plans"),
  ),
  ...dir("src/lib/db", ["accounts.ts", "client.ts", "my-plans.ts", "profiles.ts", "profile-links.ts", "friend-link.ts"]),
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
  it("the landing page is static and reaches the account only through the nav and the My Plans link", () => {
    const page = one("src/app/page.tsx");
    expect(page.text).toContain('<AppNav current="/" />');
    expect(page.text).toContain("<MyPlansLink />");
    const link = one("src/app/shell/my-plans-link.tsx");
    expect(link.text).toContain("prefetch={false}");
    expect(link.text).toMatch(/import \{[^}]*PLANS_PATH[^}]*\} from "@\/lib\/core\/my-plans"/);
    for (const n of ['href="/account"', ">Account<", "next/link", "Account"]) expect(page.text).not.toContain(n);
    expect(hits([page], ["next/headers", "cookies(", "@/lib/auth", '"use client"'])).toEqual([]);
    expect(NAV_ITEMS).toContainEqual(expect.objectContaining({ href: "/account", label: "Account" }));
    expect(one("src/app/shell/bottom-nav.tsx").text).toContain("prefetch={false}");
  });
  it("AT5: session screens don't know about accounts", () => {
    expect(hits(dir("src/app/s"), ["sign in", "signed in", "sign-in", "account"], true)).toEqual([]);
  });
  it("A2: one proxy, only for the account page, My interests, My Plans and Friends & groups", () => {
    expect(existsSync(join(ROOT, "src/middleware.ts"))).toBe(false);
    expect(one("src/proxy.ts").text).toMatch(/matcher:\s*\["\/account",\s*"\/account\/interests",\s*"\/account\/plans",\s*"\/account\/profiles"\]/);
    expect(one("src/proxy.ts").text).not.toContain(":path*");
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
  it("session code never imports My Plans account code", () => {
    expect(
      hits(S, [
        "core/my-plans", "flows/my-plans", "db/my-plans", "auth/my-plans", "saved_plans", "plan_match_requests",
        "redeem_plan_save",
      ]),
    ).toEqual([]);
  });
  it("My Plans loading never reaches Google or OpenAI", () => {
    const files = ["src/lib/flows/my-plans.ts", "src/lib/auth/my-plans.ts", "src/lib/flows/plan-seat.ts", "src/lib/plan-seat.ts"].map(one);
    expect(
      hits(files, [
        "@/lib/places", "@/lib/llm", "ensure-pool", "ensure-participant-deck", "savePoolFallback", "setParticipantDeckIfUnset",
      ]),
    ).toEqual([]);
  });
  it("every saved-plan query is scoped to the holder", () => {
    const text = one("src/lib/db/my-plans.ts").text;
    const count = (needle: string) => text.split(needle).length - 1;
    expect(count('.from("saved_plans")')).toBeGreaterThan(0);
    expect(count('.eq("user_id", userId)')).toBeGreaterThanOrEqual(count('.from("saved_plans")'));
    for (const n of ["email", "name:", "area_text"]) expect(text).not.toContain(n);
  });
  it("account cookies never on a session path", () => {
    const all = dir("src");
    const allowed = ["src/lib/core/account.ts"];
    expect(hits(all.filter((f) => !allowed.includes(f.path)), ['path: "/account"'])).toEqual([]);
    expect(hits([...dir("src/lib/auth"), ...dir("src/app/account")], ['path: "/"'])).toEqual([]);
  });
  it("the snapshot never reaches the account area's sign-in", () => {
    const files = [
      "src/lib/plan-seat.ts", "src/lib/flows/plan-seat.ts", "src/lib/db/plan-snapshot.ts", "src/lib/plan-handoff.ts",
      "src/lib/db/plan-save.ts", "src/lib/flows/plan-save.ts", "src/lib/core/plan-handoff.ts",
    ].map(one);
    expect(
      hits(files, ["@/lib/auth", "core/account", "core/my-plans", "flows/my-plans", "db/my-plans", "getUser(", "user_id"]),
    ).toEqual([]);
  });
  it("session views and polls never read saved plans", () => {
    const files = [one("src/lib/session-view.ts"), ...dir("src/app/s")];
    const needles = ["saved_plans", "plan_snapshot_pending", "record_plan_matches", "recordFinalMatches"];
    const actions = "src/app/s/[code]/actions.ts";
    expect(hits(files.filter((f) => f.path !== actions), needles)).toEqual([]);
    const text = files.find((f) => f.path === actions)!.text;
    expect(hits([{ path: actions, text }], needles.slice(0, 3))).toEqual([]);
    const uses = text.split("recordFinalMatches").length - 1;
    const inAfter = text.match(/after\(\(\) => recordFinalMatches\(/g)?.length ?? 0;
    // One import, plus every call inside after().
    expect(uses - 1).toBe(inAfter);
    expect(inAfter).toBeGreaterThan(0);
  });
  it("the account area never creates or sets a seat secret", () => {
    const files = [
      ...dir("src/app/account"), ...dir("src/lib/auth"),
      ...dir("src/lib/flows").filter((f) => basename(f.path).startsWith("my-plans")),
      one("src/lib/db/my-plans.ts"), one("src/lib/core/my-plans.ts"),
    ];
    expect(
      hits(files, [
        "newParticipantToken", "setParticipantCookie", "participantCookieName", "`p_${", '"p_"', "token_hash",
        "moved_tokens", "redeem_seat_move", "isMovedToken", "createSession", "CreateState",
      ]),
    ).toEqual([]);
  });
  it("moved markers live in session code only", () => {
    const generated = "src/lib/database.types.ts";
    const all = dir("src").filter((f) => f.path !== generated);
    expect(hits(all, ["moved_tokens"])).toEqual(["src/lib/db/sessions.ts"]);
    const move = one("src/lib/db/seat-move.ts");
    expect(move.text).toContain("redeem_seat_move");
    expect(hits([move], ["moved_tokens"])).toEqual([]);
  });
  it("the moved screen imports nothing from accounts", () => {
    const moved = one("src/app/s/[code]/views/moved.tsx");
    expect(hits([moved], ["@/lib/auth", "core/account", "my-plans"])).toEqual([]);
    expect(hits([moved], ["account", "sign in"], true)).toEqual([]);
  });
  it("no sign-in cookie path covers a session path", () => {
    const text = one("src/lib/auth/my-plans.ts").text;
    expect(text.split("/s/").length - 1).toBe(1);
    const fn = text.slice(text.indexOf("setMoveCookie"));
    expect(fn).toContain("/s/");
    expect(text.slice(0, text.indexOf("setMoveCookie"))).not.toContain("/s/");
  });
  const PROFILE_NEEDLES = [
    "core/profiles", "flows/profiles", "auth/profiles", "db/profiles", "account_profiles", "_account_profile",
    "profile_name_ok",
  ];
  it("group-profiles: session code never reads profiles", () => {
    expect(hits(S, [...PROFILE_NEEDLES, "PROFILES_PATH", "/account/profiles", "ProfileRow"])).toEqual([]);
  });
  it("group-profiles: My Plans and llm-call-log never read profiles", () => {
    const files = [
      "src/lib/core/my-plans.ts", "src/lib/db/my-plans.ts", "src/lib/auth/my-plans.ts", "src/lib/plan-seat.ts",
      "src/lib/flows/plan-seat.ts", "src/lib/db/plan-snapshot.ts", "src/lib/db/llm-calls.ts",
      "src/lib/flows/llm-call-log.ts", "src/lib/core/llm-call-log.ts",
    ].map(one);
    const flows = dir("src/lib/flows").filter((f) => basename(f.path).startsWith("my-plans"));
    expect(hits([...files, ...flows, ...dir("src/app/account/plans")], PROFILE_NEEDLES)).toEqual([]);
  });
  it("group-profiles: profile code logs only fixed names", () => {
    const files = [
      "src/lib/db/profiles.ts", "src/lib/flows/profiles.ts", "src/lib/auth/profiles.ts", "src/lib/core/profiles.ts",
    ].map(one);
    expect(hits([...files, ...dir("src/app/account/profiles")], ["console.", "logEvent(", ".message"])).toEqual([]);
  });
  it("group-profiles: every profile query is the holder's", () => {
    const text = one("src/lib/db/profiles.ts").text;
    const count = (needle: string) => text.split(needle).length - 1;
    expect(count('.from("account_profiles")')).toBeGreaterThan(0);
    expect(count('.eq("user_id", userId)')).toBeGreaterThanOrEqual(count('.from("account_profiles")'));
    for (const n of ["email", "area_text", 'select("*")']) expect(text).not.toContain(n);
  });
  it("group-profiles: cleanup never names profiles", () => {
    expect(readFileSync(join(ROOT, "scripts/db-cleanup.mjs"), "utf8")).not.toContain("account_profiles");
  });
  it("group-profiles: profiles never reach OpenAI or Google", () => {
    expect(
      hits([...dir("src/lib/llm"), ...dir("src/lib/places")], ["core/profiles", "ProfileRow", "profileLine"]),
    ).toEqual([]);
  });
  const PLANNER = "src/app/account/profiles/friends-planner.tsx";
  it("group-profiles: only the Friends screen imports the setup", () => {
    const files = [
      ...dir("src/app/account"), ...dir("src/lib/auth"), one("src/lib/core/profiles.ts"),
      one("src/lib/core/friends-plan.ts"), one("src/lib/flows/profiles.ts"), one("src/lib/db/profiles.ts"),
    ];
    expect(hits(files, ["@/app/setup", "@/app/create-form", '@/app/actions"'])).toEqual([PLANNER]);
    const text = one(PLANNER).text;
    expect(text).toContain('@/app/setup/setup-flow"');
    expect(text.split("@/app/setup").length - 1).toBe(1);
    expect(hits([one(PLANNER)], ["@/app/create-form", '@/app/actions"'])).toEqual([]);
  });
  it("group-profiles: the Friends screen passes only chip-id sets", () => {
    const planner = one(PLANNER).text;
    expect(planner).toContain("<SetupFlow mixIn={{ sets: state.sets,");
    if (planner.includes("toMixInSets")) expect(planner).toContain('from "@/lib/core/friends-plan"');
    const plan = one("src/lib/core/friends-plan.ts").text;
    const start = plan.indexOf("export function toMixInSets");
    expect(start).toBeGreaterThan(-1);
    const body = plan.slice(start, plan.indexOf("\n}\n", start));
    expect(body).toContain("[...p.interests]");
    expect(body).not.toContain("name");
  });
  it("group-profiles: session code still never reads the sign-in or names profiles", () => {
    expect(
      hits(S, [
        ...PROFILE_NEEDLES, "core/friends-plan", "friends-planner", "toMixInSets", "planReducer",
        "PROFILES_PATH", "/account/profiles",
      ]),
    ).toEqual([]);
  });
  it("group-profiles: mix-ins reach only the create, deck, pool and count code", () => {
    const all = dir("src").filter((f) => f.path !== "src/lib/database.types.ts");
    expect(hits(all, ["mix_in"]).sort()).toEqual([
      "src/lib/db/create-session.ts", "src/lib/db/picks.ts", "src/lib/db/pool.ts", "src/lib/db/sessions.ts",
    ]);
    const allowed = [
      "src/lib/core/mix-in.ts", "src/lib/flows/create-session.ts", "src/lib/flows/build-participant-deck.ts",
      "src/lib/flows/build-pool.ts", "src/app/actions.ts", "src/app/create-form.tsx", "src/app/setup/setup-flow.tsx",
      "src/lib/core/friends-plan.ts",
    ];
    const outside = hits(all, ["mixIns", "MIX_IN_FIELD"]).filter(
      (p) => !allowed.includes(p) && !p.startsWith("src/lib/db/") && !p.startsWith("src/app/account/profiles/"),
    );
    expect(outside).toEqual([]);
  });
  it("group-profiles: snapshots, results and llm-call-log never carry sets", () => {
    const files = [
      "src/lib/flows/plan-seat.ts", "src/lib/plan-seat.ts", "src/lib/db/plan-snapshot.ts",
      "src/lib/flows/llm-call-log.ts", "src/lib/db/llm-calls.ts", "src/app/s/[code]/views/results.tsx",
    ].map(one);
    expect(hits([...files, ...dir("src/lib/llm"), ...dir("src/lib/places")], ["mix_in", "mixIn", "mixInChips"])).toEqual([]);
  });

  const LINK_NEEDLES = [
    "profile-links", "friend-link", "profile_link", "check_profile_link", "save_profile_link",
    "remove_profile_link", "create_profile_ask", "FRIEND_LINK", "friendLinkPath", "/f/[code]",
  ];
  const FRIEND_ROUTE = [
    ...dir("src/app/f"), one("src/lib/flows/friend-link.ts"), one("src/lib/db/friend-link.ts"),
    one("src/lib/core/profile-links.ts"),
  ];
  it("AT28: session, setup, LLM, Places and My Plans code never reference friend links", () => {
    expect(hits(S, LINK_NEEDLES)).toEqual([]);
    const plans = [
      "src/lib/core/my-plans.ts", "src/lib/db/my-plans.ts", "src/lib/auth/my-plans.ts", "src/lib/plan-seat.ts",
      "src/lib/flows/plan-seat.ts", "src/lib/db/plan-snapshot.ts",
      "src/lib/db/llm-calls.ts", "src/lib/flows/llm-call-log.ts", "src/lib/core/llm-call-log.ts",
    ].map(one);
    const globbed = [
      ...dir("src/lib/flows").filter((f) => basename(f.path).startsWith("my-plans")),
      ...dir("src/app/account/plans"),
    ];
    expect(hits([...plans, ...globbed], LINK_NEEDLES)).toEqual([]);
  });
  it("AT19: the friend route never reads the sign-in, cookies or sessions", () => {
    expect(
      hits(FRIEND_ROUTE, [
        "@/lib/auth", "@supabase/ssr", "core/account", "next/headers", "cookies(", "headers(", "getUser(",
        "@/lib/session-view", "@/lib/participant", "db/sessions", "create-session", "@/app/s/[code]/actions",
        '@/app/actions"', "@/app/shell", "@/app/setup", "db/profiles", "flows/profiles", "db/profile-links",
        "flows/profile-links", "user_id",
      ]),
    ).toEqual([]);
  });
  it("AT19: the friend route imports only the tile and button components from session views", () => {
    const used = dir("src/app/f").flatMap((f) =>
      [...f.text.matchAll(/@\/app\/s\/\[code\]\/views\/([\w-]+)/g)].map((m) => m[1]),
    );
    for (const x of used) expect(["ui", "pick-tile"]).toContain(x);
  });
  it("AT19: the friend route never reads a profile name", () => {
    expect(hits([one("src/lib/db/friend-link.ts")], ["name", ".from(", "account_profiles"])).toEqual([]);
  });
  it("AT22: link code logs only fixed names", () => {
    const files = [
      ...FRIEND_ROUTE, one("src/lib/db/profile-links.ts"), one("src/lib/flows/profile-links.ts"),
      one("src/app/account/profiles/link-actions.ts"), one("src/app/account/profiles/link-row.tsx"),
      one("src/app/account/profiles/ask-friend.tsx"), one("src/app/account/profiles/link-share.tsx"),
    ];
    expect(hits(files, ["console.", ".message", "JSON.stringify(err"])).toEqual([]);
    const allowed = ["src/app/f/[code]/actions.ts", "src/app/f/[code]/page.tsx", "src/app/account/profiles/link-actions.ts"];
    expect(hits(files.filter((f) => !allowed.includes(f.path)), ["logEvent("])).toEqual([]);
  });
  it("AT28: the proxy still matches only the four account screens", () => {
    expect(one("src/proxy.ts").text).not.toContain("/f");
  });
  it("AT28: account and session code never import the friend page", () => {
    expect(hits([...dir("src/app/account"), ...dir("src/app/s"), ...dir("src/lib/auth")], ["@/app/f/"])).toEqual([]);
  });
});
