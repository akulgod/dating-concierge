## What & why
<!-- One feature per PR. Spec: .claude/features/<slug>/spec.md (or "no spec: bug fix / chore"). Summarise in 2–3 lines. -->

## Acceptance tests
<!-- One row per AT# in the spec. Every AT needs a test or a manual check. -->
| AT | Covered by |
|----|------------|
|    |            |

## How I verified it
<!-- Commands run, flows clicked through locally, screenshots for UI. Cloud sessions: list UI checks as manual for the user. -->

## Checklist
**Gates**
- [ ] Spec approved by the user; every `AT#` covered above; spec set to `Status: shipped`
- [ ] `npm run check`, `npm test` and `npm run build` pass
- [ ] `npx supabase test db` passes (if schema touched)
- [ ] `/code-review` and `/security-review` run on the diff; findings fixed or noted below

**Database** (skip if no migration)
- [ ] New migration in `supabase/migrations`; no applied migration edited
- [ ] RLS enabled on every new table, no policies or grants for `anon`/`authenticated` (server-only access)
- [ ] pgTAP test in `supabase/tests/` proving `anon`/`authenticated` can't read or write
- [ ] `npm run db:types` re-run and committed

**Privacy & safety** (CLAUDE.md)
- [ ] No personal data collected (names, email, phone, location, accounts)
- [ ] Per-person swipes never reach the browser; only the overlap and unattributed near-misses
- [ ] Results only after both participants finish
- [ ] Session codes unguessable; at most 2 participants; expired sessions show nothing
- [ ] Secret key only in `server-only` modules; participant token only in an httpOnly cookie, hashed in the DB

**Housekeeping**
- [ ] `.env.example` updated for any new env var
- [ ] CLAUDE.md updated if a convention or gotcha was learned

## Review notes / follow-ups
