#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

command -v node >/dev/null || { echo "Install Node $(cat .node-version) before setup." >&2; exit 1; }
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 24 ]] || { echo "Use Node $(cat .node-version) (24 LTS)." >&2; exit 1; }
pm="$(node -p 'require("./package.json").packageManager')"
export XDG_CACHE_HOME="${BOOKEY_CACHE_DIR:-$PWD/.cache}/xdg"
export XDG_STATE_HOME="${BOOKEY_CACHE_DIR:-$PWD/.cache}/state"
export XDG_DATA_HOME="${BOOKEY_CACHE_DIR:-$PWD/.cache}/data"
export COREPACK_HOME="${BOOKEY_CACHE_DIR:-$PWD/.cache}/corepack"
if command -v pnpm >/dev/null && [[ "$(pnpm --version)" == "${pm#pnpm@}" ]]; then
  runner=(pnpm)
elif command -v corepack >/dev/null; then
  runner=(corepack "$pm")
else
  echo "Install $pm or enable Corepack, then rerun setup." >&2
  exit 1
fi
"${runner[@]}" install --frozen-lockfile --store-dir "${BOOKEY_CACHE_DIR:-$PWD/.cache}/pnpm-store"
if ! node --input-type=module -e "import {chromiumPath} from './scripts/chromium.mjs'; process.exit(chromiumPath() ? 0 : 1)"; then
  "${runner[@]}" exec playwright install chromium
fi
node scripts/probe.mjs browser || { echo "Install the Playwright Chromium system libraries, or set BOOKEY_CHROMIUM_PATH to a working Chrome/Chromium executable." >&2; exit 1; }
node scripts/probe.mjs db || { echo "Run setup as a non-root user with executable temporary storage and the PostgreSQL runtime libraries." >&2; exit 1; }
