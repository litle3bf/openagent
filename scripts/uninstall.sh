#!/usr/bin/env bash
# OpenAgent uninstaller — removes containers, volumes, install dir, and .env
set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'

INSTALL_DIR="${INSTALL_DIR:-/opt/openagent}"

echo
echo -e "${RED}WARNING${NC}: This will delete OpenAgent and all its data."
echo -e "  - All containers and volumes (including the Guacamole DB)"
echo -e "  - $INSTALL_DIR (source + .env + agent_home/)"
echo
read -rp "Type 'DELETE' to confirm: " CONFIRM
if [[ "$CONFIRM" != "DELETE" ]]; then
  echo "Cancelled."
  exit 0
fi
read -rp "Are you absolutely sure? Type 'YES' to proceed: " CONFIRM2
if [[ "$CONFIRM2" != "YES" ]]; then
  echo "Cancelled."
  exit 0
fi

if [[ -f "$INSTALL_DIR/docker-compose.yml" ]]; then
  echo -e "${CYAN}→${NC} Stopping and removing containers + volumes…"
  (cd "$INSTALL_DIR" && docker compose down -v --remove-orphans) || true
fi

if [[ -d "$INSTALL_DIR" ]]; then
  echo -e "${CYAN}→${NC} Removing $INSTALL_DIR"
  rm -rf "$INSTALL_DIR"
fi

# Remove install log (optional)
read -rp "Remove install log /var/log/openagent-install.log? [y/N] " RL
if [[ "$RL" =~ ^[Yy]$ ]]; then
  rm -f /var/log/openagent-install.log
fi

echo -e "${GREEN}✓${NC} Uninstalled."
echo -e "  Docker itself was NOT removed. Run 'apt-get remove docker.io' if desired."
