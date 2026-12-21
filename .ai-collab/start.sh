#!/usr/bin/env bash
# One-time sign-in + start the ILLUSIONS (ChatGPT/Codex) vs CLAUDE argument. Run it yourself in a terminal: bash .ai-collab/start.sh
set -euo pipefail
cd "$(dirname "$0")/.."
command -v codex >/dev/null || npm install -g @openai/codex@latest
codex login status >/dev/null 2>&1 || { echo "Sign in to ChatGPT for Codex:"; codex login; }
claude auth status >/dev/null 2>&1 || { echo "Sign in to Claude:"; claude auth login; }
read -r -p "What should they fight about / work on? " TASK </dev/tty
[ -n "$TASK" ] || { echo "No task entered."; exit 0; }
read -r -p "How many turns? [4] " TURNS </dev/tty
TURNS="${TURNS:-4}" node .ai-collab/bridge.mjs "$TASK"
