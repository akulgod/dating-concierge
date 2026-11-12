#!/usr/bin/env node
// Stop: if code changed and is uncommitted, lint + typecheck must pass before the agent hands back.
// Exit 2 keeps the agent working and feeds the failure back to it.
import { execFileSync, spawnSync } from "node:child_process";

const input = JSON.parse(await new Response(process.stdin).text());
// Already continuing because of this hook: don't loop.
if (input.stop_hook_active) process.exit(0);

const cwd = input.cwd || process.cwd();

let status = "";
try {
  status = execFileSync("git", ["-C", cwd, "status", "--porcelain", "--untracked-files=all"], { encoding: "utf8" });
} catch {
  process.exit(0);
}

const codeChanged = status
  .split("\n")
  .some((l) => /\.(tsx?|mjs|cjs|js)$/.test(l.trim()) || /(?:tsconfig|eslint\.config|package)\./.test(l));
if (!codeChanged) process.exit(0);

for (const script of ["lint", "typecheck"]) {
  const r = spawnSync("npm", ["run", "--silent", script], { cwd, encoding: "utf8" });
  if (r.status !== 0) {
    const out = `${r.stdout}${r.stderr}`.trim().split("\n").slice(-40).join("\n");
    process.stderr.write(`npm run ${script} failed. Fix it before finishing:\n${out}\n`);
    process.exit(2);
  }
}
