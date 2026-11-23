#!/usr/bin/env bash
# Start local Supabase in a Claude cloud session and point .env.local at it.
# The keys written are the CLI's local-only defaults, never hosted project keys.
#   scripts/cloud-supabase.sh            db + rest API (what the app uses), writes .env.local
#   scripts/cloud-supabase.sh --db-only  just Postgres, for pgTAP and db:types
# Needs supabase/config.toml and the supabase CLI dev dependency (added in core-loop T03).
set -euo pipefail
cd "$(dirname "$0")/.."
# It overwrites .env.local and starts dockerd with sudo: never on your own machine.
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  echo "cloud-supabase.sh is for Claude cloud sessions only. Locally, run npx supabase start." >&2
  exit 1
fi
if [ ! -f supabase/config.toml ]; then
  echo "No supabase/config.toml yet: the database hasn't been set up in this branch." >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  SUDO=""
  [ "$(id -u)" -eq 0 ] || SUDO="sudo"
  $SUDO sh -c 'nohup dockerd >/tmp/dockerd.log 2>&1 &'
  for _ in $(seq 1 30); do
    docker info >/dev/null 2>&1 && break
    sleep 1
  done
  docker info >/dev/null 2>&1 || { echo "dockerd did not start; see /tmp/dockerd.log" >&2; exit 1; }
fi

if [ "${1:-}" = "--db-only" ]; then
  npx supabase db start
  exit 0
fi

# After --db-only, `supabase start` sees the db running and exits early without starting
# the API, so stop that partial stack first. `supabase stop` keeps the data volume.
project_id="$(sed -n 's/^project_id *= *"\(.*\)"/\1/p' supabase/config.toml)"
running() { [ -n "$(docker ps -q --filter "name=^supabase_$1_${project_id}\$")" ]; }
if running db && ! running kong; then
  npx supabase stop
fi

# The app only needs Postgres + the REST API (via kong); skip the rest to start faster.
npx supabase start -x studio,realtime,imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta

eval "$(npx supabase status -o env 2>/dev/null | grep -E '^(API_URL|SECRET_KEY|PUBLISHABLE_KEY)=')"
: "${API_URL:?Supabase API is not running; see npx supabase status}" "${SECRET_KEY:?}"
cat > .env.local <<ENV
NEXT_PUBLIC_SUPABASE_URL=$API_URL
SUPABASE_SECRET_KEY=$SECRET_KEY
SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
ENV
echo "Supabase is up and .env.local points at it."
