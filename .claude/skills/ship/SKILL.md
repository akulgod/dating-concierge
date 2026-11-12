---
name: ship
description: Finish a feature branch in dating-concierge - run every local gate, review the diff for bugs and security, then push and open a PR for the user to merge. Use when a feature is implemented and the user says ship it, open a PR, or wrap up.
---

# Ship a feature branch

Run these in order. Stop and report if any step fails; don't paper over it.

1. **Spec check.** If this branch implements a feature, find its `.claude/features/<slug>/spec.md`. Every `AT#` must map to a passing test or a manual check you actually did; list any gaps instead of shipping past them. Set the spec to `Status: shipped`.
2. **Branch check.** `git branch --show-current` must not be `main`. Working tree changes are committed in small, focused commits.
3. **Local gates.**
   - `npm run check` (lint + typecheck)
   - `npm test`
   - `npm run build`
   - If anything under `supabase/` changed: in a cloud session (`CLAUDE_CODE_REMOTE=true`) first start the database with `scripts/cloud-supabase.sh --db-only` (it also starts dockerd); then `npx supabase migration up` (applies new migrations without wiping local data; only use `db reset` if the user agrees), `npx supabase test db`, then `npm run db:types` and confirm `git diff --exit-code src/lib/database.types.ts`.
4. **Review the diff against main.**
   - Run `/code-review` on the branch. Fix confirmed findings.
   - Run `/security-review`. For this project check especially: RLS on and no grants for `anon`/`authenticated` on every table, `server-only` around the secret key, participant tokens only in httpOnly cookies (hashed in the DB), no per-person swipes reaching the browser, and the privacy & safety principles in CLAUDE.md.
   - Re-run step 3 if you changed code.
5. **PR.** Push the branch (`git push -u origin HEAD`) and open a PR with `gh pr create`, filling `.github/pull_request_template.md` honestly, including the AT table: tick only what you actually verified, list anything skipped.
   - **Cloud session** (`CLAUDE_CODE_REMOTE=true`): `gh pr ...` commands fail there (the GitHub proxy blocks GraphQL). Write the body to a temp file and use REST: `gh api repos/akulgod/dating-concierge/pulls -f head="$(git branch --show-current)" -f base=main -f title="..." -F body=@<file>`; the response's `html_url` is the PR link. Check CI with `gh api repos/akulgod/dating-concierge/commits/$(git rev-parse HEAD)/check-runs`. Find an existing PR with `gh api "repos/akulgod/dating-concierge/pulls?head=akulgod:<branch>"`.
6. **Hand off.** Give the user the PR link and a short summary. Do not merge; the user reviews and merges on GitHub.
