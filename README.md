# Swipe it out

Can't decide what to do? One person starts a session and shares a link. You both swipe through activity ideas on your own phones, then see the ones you *both* liked.

Working repo name: `dating-concierge`. Product context, architecture and workflow are in [CLAUDE.md](CLAUDE.md); feature specs are in `.claude/features/`.

## Develop

Requires Node 26 (see `.nvmrc`).

```bash
npm ci
npm run dev      # http://localhost:3000
npm run check    # lint + typecheck
npm test         # unit tests (Vitest)
npm run build

npx supabase start   # local database (Docker), ports 553xx
npm run db:test      # database tests (pgTAP)
```

Copy `.env.example` to `.env.local` and fill it from `npx supabase status -o env`.
