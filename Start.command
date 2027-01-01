#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin"
if ! command -v uv >/dev/null; then
 echo "Install uv first with brew install uv or see https://docs.astral.sh/uv/."
 read -r -p "Press Return to close." _
 exit 1
fi
uv sync --locked
uv run --locked playwright install chromium --only-shell
exec uv run --locked streamlit run app.py --server.address 127.0.0.1 --server.port 8501
