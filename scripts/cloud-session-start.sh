#!/usr/bin/env bash
# SessionStart hook: prepares a Claude cloud session. Does nothing on your own machine.
# stdout becomes context for Claude, so command noise goes to stderr.
set -euo pipefail
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/..}"

# Node from .nvmrc, installed by scripts/cloud-setup.sh (the environment's setup script).
node_bin="/opt/node$(tr -d '[:space:]' < .nvmrc)/bin"
if [ -x "$node_bin/node" ]; then
  export PATH="$node_bin:$PATH"
  if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
    echo "export PATH=\"$node_bin:\$PATH\"" >> "$CLAUDE_ENV_FILE"
  fi
else
  echo "Node $(cat .nvmrc) is missing from this VM: the cloud environment's setup script should be scripts/cloud-setup.sh. Using $(node -v)."
fi

# Dependencies, reinstalled only when the lockfile or Node changes. The Stop hook needs them.
hash="$(node -v) $(sha256sum package-lock.json | cut -d' ' -f1)"
if [ "$(cat node_modules/.lock.sha256 2>/dev/null)" != "$hash" ]; then
  npm ci --no-audit --no-fund >&2
  echo "$hash" > node_modules/.lock.sha256
fi

# Placeholders (same as CI) so `npm run build` works. scripts/cloud-supabase.sh
# replaces this with the local Supabase stack's keys when DB work needs them.
if [ ! -f .env.local ]; then
  cat > .env.local <<'ENV'
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_SECRET_KEY=sb_secret_ci_placeholder
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
ENV
fi

echo "Cloud session ready: Node $(node -v), dependencies installed. Supabase is not running; start it with scripts/cloud-supabase.sh (--db-only for pgTAP and db:types)."
