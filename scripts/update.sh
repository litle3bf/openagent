#!/usr/bin/env bash
# Pulls latest code, rebuilds containers, restarts the stack
set -euo pipefail

CYAN='\033[0;36m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'

INSTALL_DIR="${INSTALL_DIR:-/opt/openagent}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "$SCRIPT_DIR/docker-compose.yml" ]]; then
  INSTALL_DIR="$SCRIPT_DIR"
fi

if [[ ! -d "$INSTALL_DIR/.git" ]]; then
  echo -e "${YELLOW}!${NC} $INSTALL_DIR is not a git repo. Skipping pull."
else
  echo -e "${CYAN}→${NC} Pulling latest from origin…"
  cd "$INSTALL_DIR"
  git pull --quiet
fi

cd "$INSTALL_DIR"
echo -e "${CYAN}→${NC} Rebuilding containers…"
docker compose build --pull

echo -e "${CYAN}→${NC} Restarting services…"
docker compose up -d --remove-orphans

echo -e "${GREEN}✓${NC} Update complete."
