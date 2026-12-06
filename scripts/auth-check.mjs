// Proves the Supabase Auth rules the accounts feature relies on, against any project. Plain fetch.
// Prints only PASS/FAIL lines (a FAIL may carry an HTTP status), never
// emails, passwords, tokens or response bodies. Throwaway users are deleted in a finally.
import { randomBytes } from "node:crypto";

const NEEDED = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"];
const missing = NEEDED.filter((n) => !process.env[n]);
if (missing.length) {
  console.error(`Missing environment variable(s): ${missing.join(", ")} (see .env.example).`);
  process.exit(1);
}
const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/+$/, "");
const PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY;
const AUTH = `${URL_BASE}/auth/v1`;

function pub(path, init = {}) {
  return fetch(`${AUTH}${path}`, {
    ...init,
    headers: { apikey: PUBLISHABLE, "content-type": "application/json", ...(init.headers ?? {}) },
  });
}
function admin(path, init = {}) {
  return fetch(`${AUTH}${path}`, {
    ...init,
    headers: {
      apikey: SECRET,
      authorization: `Bearer ${SECRET}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}
const post = (body) => ({ method: "POST", body: JSON.stringify(body) });
const ok = (r) => r.status >= 200 && r.status < 300;
const hex = () => randomBytes(8).toString("hex");
const newEmail = () => `auth-check-${hex()}@example.invalid`;
const newPassword = () => randomBytes(15).toString("base64url").slice(0, 20);

const created = []; // user ids to delete
let failures = 0;

async function userIdByEmail(email) {
  const r = await admin("/admin/users?per_page=1000");
  if (!r.ok) return undefined;
  const body = await r.json();
  return body.users?.find((u) => u.email === email)?.id;
}
async function signIn(email, password) {
  const r = await pub("/token?grant_type=password", post({ email, password }));
  const body = r.status === 200 ? await r.json() : {};
  return { status: r.status, access: body.access_token, refresh: body.refresh_token };
}
async function createUser() {
  const email = newEmail();
  const password = newPassword();
  const r = await admin("/admin/users", post({ email, password, email_confirm: true }));
  if (!ok(r)) return { status: r.status };
  const body = await r.json();
  created.push(body.id);
  return { id: body.id, email, password, status: r.status };
}
const asUser = (access, extra = {}) => ({
  headers: { authorization: `Bearer ${access}` },
  ...extra,
});
const denied = (s) => s === 401 || s === 403;

async function check(name, fn) {
  try {
    const result = await fn();
    if (result === true) {
      console.log(`PASS ${name}`);
    } else {
      failures++;
      console.log(`FAIL ${name}${result ? ` (${result})` : ""}`);
    }
  } catch {
    failures++;
    console.log(`FAIL ${name} (request error)`);
  }
}

try {
  await check("AT7 email sign-up is closed", async () => {
    const email = newEmail();
    const r = await pub("/signup", post({ email, password: newPassword() }));
    if (ok(r)) return `status ${r.status}`;
    const id = await userIdByEmail(email);
    if (id) {
      created.push(id);
      return "user was created";
    }
    return true;
  });

  await check("AT7 anonymous sign-in is closed", async () => {
    const r = await pub("/signup", post({}));
    return ok(r) ? `status ${r.status}` : true;
  });

  await check("AT7 OTP sign-up is closed", async () => {
    const email = newEmail();
    const r = await pub("/otp", post({ email, create_user: true }));
    if (ok(r)) return `status ${r.status}`;
    const id = await userIdByEmail(email);
    if (id) {
      created.push(id);
      return "user was created";
    }
    return true;
  });

  await check("AT7 phone is closed", async () => {
    const r = await pub("/otp", post({ phone: "+15555550100" }));
    return ok(r) ? `status ${r.status}` : true;
  });

  await check("AT7 other providers are closed", async () => {
    const r = await pub("/authorize?provider=github", { redirect: "manual" });
    const loc = r.headers.get("location") ?? "";
    if (loc.startsWith("https://github.com/")) return "redirected to the provider";
    if (r.status >= 400) return true;
    return loc.includes("error=") ? true : `status ${r.status}`;
  });

  await check("AT7 invite is refused", async () => {
    const email = newEmail();
    const r = await admin("/invite", post({ email }));
    const body = await r.json().catch(() => ({}));
    const id = await userIdByEmail(email);
    if (id) {
      created.push(id);
      return "user was created";
    }
    const message = body.msg ?? body.message ?? "";
    return r.status === 403 && message.includes("Sign-ups are closed.")
      ? true
      : `status ${r.status}`;
  });

  let user; // used by checks 6 to 9
  await check("AT8 owner-created user signs in", async () => {
    user = await createUser();
    if (!user.id) return `status ${user.status}`;
    const s = await signIn(user.email, user.password);
    return s.status === 200 && s.access ? true : `status ${s.status}`;
  });

  await check("AT26 password reset: old fails, new works", async () => {
    if (!user?.id) return "no user";
    const next = newPassword();
    const r = await admin(`/admin/users/${user.id}`, {
      method: "PUT",
      body: JSON.stringify({ password: next }),
    });
    if (!ok(r)) return `status ${r.status}`;
    const old = await signIn(user.email, user.password);
    if (old.status !== 400) return `old password status ${old.status}`;
    const fresh = await signIn(user.email, next);
    if (fresh.status !== 200) return `new password status ${fresh.status}`;
    user.password = next;
    return true;
  });

  await check("AT29 local sign-out ends the session", async () => {
    if (!user?.id) return "no user";
    const s1 = await signIn(user.email, user.password);
    if (!s1.access) return `sign-in status ${s1.status}`;
    const out = await pub("/logout?scope=local", { method: "POST", ...asUser(s1.access) });
    if (!ok(out)) return `logout status ${out.status}`;
    const r = await pub("/user", asUser(s1.access));
    return denied(r.status) ? true : `user status ${r.status}`;
  });

  await check("AT30 global sign-out ends every session", async () => {
    if (!user?.id) return "no user";
    const s2 = await signIn(user.email, user.password);
    const s3 = await signIn(user.email, user.password);
    if (!s2.access || !s3.access) return "sign-in failed";
    const out = await pub("/logout?scope=global", { method: "POST", ...asUser(s2.access) });
    if (!ok(out)) return `logout status ${out.status}`;
    const r = await pub("/user", asUser(s3.access));
    if (!denied(r.status)) return `user status ${r.status}`;
    const refresh = await pub(
      "/token?grant_type=refresh_token",
      post({ refresh_token: s3.refresh }),
    );
    return ok(refresh) ? `refresh status ${refresh.status}` : true;
  });

  await check("AT41 data API denies the publishable key", async () => {
    const rest = `${URL_BASE}/rest/v1`;
    const h = { apikey: PUBLISHABLE };
    const attempts = [
      await fetch(`${rest}/sessions?select=id&limit=1`, { headers: h }),
      await fetch(`${rest}/password_attempts?select=id&limit=1`, { headers: h }),
      await fetch(`${rest}/rpc/begin_password_attempt`, {
        method: "POST",
        headers: { ...h, "content-type": "application/json" },
        body: JSON.stringify({ p_key: "a".repeat(64) }),
      }),
      await fetch(`${rest}/account_interests?select=user_id&limit=1`, { headers: h }),
      await fetch(`${rest}/rpc/set_account_interests`, {
        method: "POST",
        headers: { ...h, "content-type": "application/json" },
        body: JSON.stringify({ p_user: "00000000-0000-0000-0000-000000000000", p_interests: ["eat"] }),
      }),
    ];
    const statuses = attempts.map((r) => r.status);
    return statuses.every(denied) ? true : `statuses ${statuses.join(",")}`;
  });

  await check("AT35 deleted user can't sign in or use a token", async () => {
    const u = await createUser();
    if (!u.id) return `status ${u.status}`;
    const s4 = await signIn(u.email, u.password);
    if (!s4.access) return `sign-in status ${s4.status}`;
    const del = await admin(`/admin/users/${u.id}`, { method: "DELETE" });
    if (!ok(del)) return `delete status ${del.status}`;
    created.splice(created.indexOf(u.id), 1);
    const r = await pub("/user", asUser(s4.access));
    if (![401, 403, 404].includes(r.status)) return `user status ${r.status}`;
    const again = await signIn(u.email, u.password);
    return again.status === 400 ? true : `sign-in status ${again.status}`;
  });
  await check("my-interests AT24 a signed-in token can't reach interests", async () => {
    const rest = `${URL_BASE}/rest/v1`;
    const u = await createUser();
    if (!u.id) return `status ${u.status}`;
    const s = await signIn(u.email, u.password);
    if (!s.access) return `sign-in status ${s.status}`;
    const h = { apikey: PUBLISHABLE, authorization: `Bearer ${s.access}` };
    const attempts = [
      await fetch(`${rest}/account_interests?select=user_id&limit=1`, { headers: h }),
      await fetch(`${rest}/rpc/set_account_interests`, {
        method: "POST",
        headers: { ...h, "content-type": "application/json" },
        body: JSON.stringify({ p_user: u.id, p_interests: ["eat"] }),
      }),
    ];
    const statuses = attempts.map((r) => r.status);
    return statuses.every(denied) ? true : `statuses ${statuses.join(",")}`;
  });

  await check("my-interests AT22 interests go with the account", async () => {
    const rest = `${URL_BASE}/rest/v1`;
    const h = { apikey: SECRET, authorization: `Bearer ${SECRET}`, "content-type": "application/json" };
    const u = await createUser();
    if (!u.id) return `status ${u.status}`;
    const set = await fetch(`${rest}/rpc/set_account_interests`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ p_user: u.id, p_interests: ["eat", "parks"] }),
    });
    if (!ok(set)) return `set status ${set.status}`;
    const url = `${rest}/account_interests?select=user_id&user_id=eq.${u.id}`;
    const before = await fetch(url, { headers: h });
    if (!ok(before)) return `read status ${before.status}`;
    const rowsBefore = await before.json();
    if (!Array.isArray(rowsBefore) || rowsBefore.length !== 1) return `rows ${rowsBefore?.length}`;
    const del = await admin(`/admin/users/${u.id}`, { method: "DELETE" });
    if (!ok(del)) return `delete status ${del.status}`;
    created.splice(created.indexOf(u.id), 1);
    const after = await fetch(url, { headers: h });
    if (!ok(after)) return `read status ${after.status}`;
    const rowsAfter = await after.json();
    return Array.isArray(rowsAfter) && rowsAfter.length === 0 ? true : `rows ${rowsAfter?.length}`;
  });

  await check("my-plans saved plans are unreachable from the data API", async () => {
    const rest = `${URL_BASE}/rest/v1`;
    const u = await createUser();
    if (!u.id) return `status ${u.status}`;
    const s = await signIn(u.email, u.password);
    if (!s.access) return `sign-in status ${s.status}`;
    const statuses = [];
    for (const h of [{ apikey: PUBLISHABLE }, { apikey: PUBLISHABLE, authorization: `Bearer ${s.access}` }]) {
      const read = await fetch(`${rest}/saved_plans?select=id&limit=1`, { headers: h });
      const rpc = await fetch(`${rest}/rpc/redeem_plan_save`, {
        method: "POST",
        headers: { ...h, "content-type": "application/json" },
        body: JSON.stringify({ p_code_hash: "a".repeat(64), p_user: u.id }),
      });
      statuses.push(read.status, rpc.status);
    }
    return statuses.every((x) => denied(x) || x === 404) ? true : `statuses ${statuses.join(",")}`;
  });

  await check("my-plans saved plans go with the account", async () => {
    const rest = `${URL_BASE}/rest/v1`;
    const h = { apikey: SECRET, authorization: `Bearer ${SECRET}`, "content-type": "application/json" };
    const u = await createUser();
    if (!u.id) return `status ${u.status}`;
    const plan = await fetch(`${rest}/saved_plans`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ user_id: u.id, participant_id: null, group_size: 2 }),
    });
    if (!ok(plan)) return `plan insert status ${plan.status}`;
    const req = await fetch(`${rest}/plan_match_requests`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ user_id: u.id }),
    });
    if (!ok(req)) return `request insert status ${req.status}`;
    const count = async (table) => {
      const r = await fetch(`${rest}/${table}?select=user_id&user_id=eq.${u.id}`, { headers: h });
      if (!ok(r)) return -1;
      const rows = await r.json();
      return Array.isArray(rows) ? rows.length : -1;
    };
    const before = [await count("saved_plans"), await count("plan_match_requests")];
    if (before.join() !== "1,1") return `rows ${before.join(",")}`;
    const del = await admin(`/admin/users/${u.id}`, { method: "DELETE" });
    if (!ok(del)) return `delete status ${del.status}`;
    created.splice(created.indexOf(u.id), 1);
    const after = [await count("saved_plans"), await count("plan_match_requests")];
    return after.join() === "0,0" ? true : `rows ${after.join(",")}`;
  });

  await check("group-profiles profiles are unreachable from the data API", async () => {
    const rest = `${URL_BASE}/rest/v1`;
    const u = await createUser();
    if (!u.id) return `status ${u.status}`;
    const s = await signIn(u.email, u.password);
    if (!s.access) return `sign-in status ${s.status}`;
    const statuses = [];
    for (const h of [{ apikey: PUBLISHABLE }, { apikey: PUBLISHABLE, authorization: `Bearer ${s.access}` }]) {
      const post = (fn, body) =>
        fetch(`${rest}/rpc/${fn}`, {
          method: "POST",
          headers: { ...h, "content-type": "application/json" },
          body: JSON.stringify(body),
        });
      const read = await fetch(`${rest}/account_profiles?select=id&limit=1`, { headers: h });
      const create = await post("create_account_profile", {
        p_user: u.id, p_kind: "friend", p_name: "Sam", p_name_key: "sam", p_interests: ["eat"],
      });
      const update = await post("update_account_profile", {
        p_user: u.id, p_id: "00000000-0000-0000-0000-000000000000", p_name: "Sam", p_name_key: "sam", p_interests: ["eat"],
      });
      statuses.push(read.status, create.status, update.status);
    }
    return statuses.every((x) => denied(x) || x === 404) ? true : `statuses ${statuses.join(",")}`;
  });

  await check("group-profiles profiles go with the account", async () => {
    const rest = `${URL_BASE}/rest/v1`;
    const h = { apikey: SECRET, authorization: `Bearer ${SECRET}`, "content-type": "application/json" };
    const u = await createUser();
    if (!u.id) return `status ${u.status}`;
    for (const [kind, name] of [["friend", "Sam"], ["group", "Crew"]]) {
      const r = await fetch(`${rest}/rpc/create_account_profile`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ p_user: u.id, p_kind: kind, p_name: name, p_name_key: name.toLowerCase(), p_interests: ["eat"] }),
      });
      if (!ok(r)) return `create status ${r.status}`;
    }
    const count = async () => {
      const r = await fetch(`${rest}/account_profiles?select=id&user_id=eq.${u.id}`, { headers: h });
      if (!ok(r)) return -1;
      const rows = await r.json();
      return Array.isArray(rows) ? rows.length : -1;
    };
    const before = await count();
    if (before !== 2) return `rows ${before}`;
    const del = await admin(`/admin/users/${u.id}`, { method: "DELETE" });
    if (!ok(del)) return `delete status ${del.status}`;
    created.splice(created.indexOf(u.id), 1);
    const after = await count();
    return after === 0 ? true : `rows ${after}`;
  });

  await check("shared-link-profiles friend links are unreachable from the data API", async () => {
    const rest = `${URL_BASE}/rest/v1`;
    const u = await createUser();
    if (!u.id) return `status ${u.status}`;
    const s = await signIn(u.email, u.password);
    if (!s.access) return `sign-in status ${s.status}`;
    const zero = "0".repeat(64);
    const statuses = [];
    for (const h of [{ apikey: PUBLISHABLE }, { apikey: PUBLISHABLE, authorization: `Bearer ${s.access}` }]) {
      const post = (fn, body) =>
        fetch(`${rest}/rpc/${fn}`, {
          method: "POST",
          headers: { ...h, "content-type": "application/json" },
          body: JSON.stringify(body),
        });
      const links = await fetch(`${rest}/profile_links?select=profile_id&limit=1`, { headers: h });
      const taps = await fetch(`${rest}/profile_link_taps?select=id&limit=1`, { headers: h });
      const ask = await post("create_profile_ask", { p_user: u.id, p_name: "Sam", p_name_key: "sam", p_code_hash: zero });
      const checkLink = await post("check_profile_link", { p_code_hash: zero });
      const save = await post("save_profile_link", { p_code_hash: zero, p_interests: ["eat"] });
      const remove = await post("remove_profile_link", { p_code_hash: zero });
      const list = await post("list_account_profiles", { p_user: u.id });
      statuses.push(links.status, taps.status, ask.status, checkLink.status, save.status, remove.status, list.status);
    }
    return statuses.every((x) => denied(x) || x === 404) ? true : `statuses ${statuses.join(",")}`;
  });

  await check("shared-link-profiles friend links go with the account", async () => {
    const rest = `${URL_BASE}/rest/v1`;
    const h = { apikey: SECRET, authorization: `Bearer ${SECRET}`, "content-type": "application/json" };
    const u = await createUser();
    if (!u.id) return `status ${u.status}`;
    const rpc = (fn, body) => fetch(`${rest}/rpc/${fn}`, { method: "POST", headers: h, body: JSON.stringify(body) });
    const alexHash = randomBytes(32).toString("hex");
    for (const [name, hash] of [["Sam", randomBytes(32).toString("hex")], ["Alex", alexHash]]) {
      const r = await rpc("create_profile_ask", { p_user: u.id, p_name: name, p_name_key: name.toLowerCase(), p_code_hash: hash });
      if (!ok(r)) return `ask status ${r.status}`;
    }
    const saved = await rpc("save_profile_link", { p_code_hash: alexHash, p_interests: ["eat"] });
    if (!ok(saved)) return `save status ${saved.status}`;
    const rows = async (path) => {
      const r = await fetch(`${rest}/${path}`, { headers: h });
      if (!ok(r)) return -1;
      const body = await r.json();
      return Array.isArray(body) ? body : -1;
    };
    const profiles = await rows(`account_profiles?select=id&user_id=eq.${u.id}`);
    if (profiles === -1 || profiles.length !== 2) return "profiles not created";
    const ids = profiles.map((p) => p.id).join(",");
    const counts = async () => [
      (await rows(`account_profiles?select=id&user_id=eq.${u.id}`)).length,
      (await rows(`profile_links?select=profile_id&profile_id=in.(${ids})`)).length,
      (await rows(`profile_link_taps?select=id&profile_id=in.(${ids})`)).length,
    ];
    const before = await counts();
    if (before[1] !== 2 || before[2] !== 1) return `rows ${before.join(",")}`;
    const del = await admin(`/admin/users/${u.id}`, { method: "DELETE" });
    if (!ok(del)) return `delete status ${del.status}`;
    created.splice(created.indexOf(u.id), 1);
    const after = await counts();
    return after.join() === "0,0,0" ? true : `rows ${after.join(",")}`;
  });
} finally {
  let cleanupFailed = false;
  for (const id of created) {
    try {
      const r = await admin(`/admin/users/${id}`, { method: "DELETE" });
      if (!ok(r) && r.status !== 404) cleanupFailed = true;
    } catch {
      cleanupFailed = true;
    }
  }
  if (cleanupFailed) {
    failures++;
    console.log("FAIL cleanup");
  }
}

console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
