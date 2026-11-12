#!/usr/bin/env bash
# Setup script for the Claude cloud environment ("Develop" at claude.ai/code).
# This file is the source copy: paste it into the environment's "Setup script" field.
# It runs in cloud VMs only, before Claude starts, and the result is cached for ~7 days,
# so it must finish well within ~5 minutes. Project setup (npm ci, .env.local) lives in
# scripts/cloud-session-start.sh instead, which runs on every session.
set -euo pipefail

# Keep in sync with .nvmrc. The VM only ships Node 20-22.
NODE_MAJOR=26
NODE_DIR="/opt/node${NODE_MAJOR}"
SUDO=""
[ "$(id -u)" -eq 0 ] || SUDO="sudo"

if ! "$NODE_DIR/bin/node" -v 2>/dev/null | grep -q "^v${NODE_MAJOR}\."; then
  base="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"
  tmp="$(mktemp -d)"
  curl -fsSL "$base/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
  tarball="$(awk '/linux-x64\.tar\.xz$/ {print $2}' "$tmp/SHASUMS256.txt")"
  curl -fsSL "$base/$tarball" -o "$tmp/$tarball"
  (cd "$tmp" && grep " ${tarball}\$" SHASUMS256.txt | sha256sum -c -)
  $SUDO mkdir -p "$NODE_DIR"
  $SUDO tar -xJf "$tmp/$tarball" -C "$NODE_DIR" --strip-components=1
  rm -rf "$tmp"
fi

# Also link into /usr/local/bin for anything that resolves node there. Hooks don't read
# CLAUDE_ENV_FILE, and the current image puts /opt/node22/bin ahead of /usr/local/bin, so
# hooks run on Node 22; lint and typecheck work there.
for bin in node npm npx corepack; do
  $SUDO ln -sf "$NODE_DIR/bin/$bin" "/usr/local/bin/$bin"
done

"$NODE_DIR/bin/node" -v
