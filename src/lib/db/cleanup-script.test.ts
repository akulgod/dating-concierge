import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const script = readFileSync(join(process.cwd(), "scripts/db-cleanup.mjs"), "utf8");

describe("db-cleanup script", () => {
  it("purges password attempts", () => {
    expect(script).toContain("purge_old_password_attempts");
  });

  it("purges expired plan hand-offs", () => {
    expect(script).toContain("purge_plan_handoffs");
  });

  it("purges expired friend links and their taps", () => {
    expect(script).toContain("purge_profile_links");
  });

  it("AT40: never deletes accounts", () => {
    for (const bad of ["auth.admin", "deleteUser", "auth.users", 'schema("auth")', ".schema('auth')"]) {
      expect(script).not.toContain(bad);
    }
  });
});
