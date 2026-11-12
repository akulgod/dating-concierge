#!/usr/bin/env node
// PreToolUse(Bash): keep agents off main. Exit 2 blocks the command and shows stderr to Claude.
import { execFileSync } from "node:child_process";

const input = JSON.parse(await new Response(process.stdin).text());
const cmd = input.tool_input?.command ?? "";
const cwd = input.cwd || process.cwd();

function branch() {
  try {
    return execFileSync("git", ["-C", cwd, "symbolic-ref", "--short", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

function block(reason) {
  process.stderr.write(`Blocked by .claude/hooks/guard-git.mjs: ${reason}\n`);
  process.exit(2);
}

// Drop quoted strings so commit messages don't count as flags or refs.
const unquote = (s) => s.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
// Check each simple command on its own so words in one (`gh pr create --base main`)
// don't trip rules meant for another.
const segments = unquote(cmd)
  .split(/&&|\|\||[;|\n]/)
  .map((s) => s.trim().replace(/^(?:\(|then\s+|do\s+)+/, ""));
const isGit = (s, sub) => new RegExp(`^git\\s+(?:-C\\s+\\S+\\s+)?(?:${sub})\\b`).test(s);
const seg = "[^/\\s\"']+";
const apiWrite = new RegExp(
  `repos/${seg}/${seg}/(?:pulls/${seg}/(?:merge|ccr/auto_merge)|merges|git/refs)(?![\\w-])`,
);
const onMain = ["main", "master"].includes(branch());

for (const s of segments) {
  if (onMain && isGit(s, "commit|merge|cherry-pick|revert|am")) {
    block("you are on main. Create a feature branch first: git switch -c feat/<name>");
  }

  if (isGit(s, "commit|push") && /(?:^|\s)--no-verify\b/.test(s)) {
    block("--no-verify skips checks. Fix the failure instead.");
  }

  if (isGit(s, "push")) {
    if (/(?:^|\s)(?:--force(?!-with-lease)|-f)(?:\s|$)/.test(s)) {
      block("force push. Use --force-with-lease on your own feature branch if you must.");
    }
    if (/(?:^|[\s:+])(?:main|master)(?:\s|$)/.test(s)) {
      block("pushing to main. Push your feature branch and open a PR.");
    }
    if (onMain) {
      block("pushing while on main. Switch to your feature branch.");
    }
  }

  // `GH_PAGER= gh ...` and `command gh ...` are still gh.
  const gh = s.replace(/^(?:(?:command|env)\s+|\w+=\S*\s+)+/, "");
  if (/^gh\s+pr\s+merge\b/.test(gh)) {
    block("merging PRs is the human's job. Ask the user to review and merge.");
  }

  // Cloud sessions reach GitHub over REST (`gh pr` needs GraphQL, which the proxy blocks),
  // so close the REST routes to merging, auto-merge (the proxy's /ccr/auto_merge) and moving
  // refs too. Match the raw command, since the endpoint may be quoted, but only as a
  // repos/<owner>/<repo>/... path so a PR title that mentions a route still passes.
  if (/^gh\s+api\b/.test(gh) && apiWrite.test(cmd)) {
    block("merging or moving refs through the API is the human's job. Push a branch and open a PR.");
  }
}
