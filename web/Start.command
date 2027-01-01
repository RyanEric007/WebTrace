#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin"
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=22?0:1)'; then
 echo "Install Node.js 22 or newer from https://nodejs.org or with brew install node."
 read -r -p "Press Return to close." _
 exit 1
fi
if [[ ! -f duckdb-mvp.wasm && ! -f dist/duckdb-mvp.wasm ]]; then
 npm ci
 npm run build
fi
export WEBTRACE_OPEN=1
exec node serve.mjs
