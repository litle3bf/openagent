#!/usr/bin/env bash
# Quick health check of every part of the stack
set -uo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'

INSTALL_DIR="${INSTALL_DIR:-/opt/openagent}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "$SCRIPT_DIR/docker-compose.yml" ]]; then
  INSTALL_DIR="$SCRIPT_DIR"
fi
cd "$INSTALL_DIR"

pass() { echo -e "${GREEN}✓${NC} $*"; }
fail() { echo -e "${RED}✗${NC} $*"; FAILS=$((FAILS+1)); }
warn() { echo -e "${YELLOW}!${NC} $*"; }

FAILS=0
echo
echo -e "${BOLD}OpenAgent doctor${NC} — checking your installation"
echo -e "${CYAN}─────────────────────────────────────────────${NC}"
echo

# Docker
if command -v docker &>/dev/null; then
  pass "Docker installed: $(docker --version | awk '{print $3}' | tr -d ',')"
else
  fail "Docker not installed"
fi

if docker compose version &>/dev/null; then
  pass "Docker Compose: $(docker compose version --short)"
else
  fail "docker compose plugin missing"
fi

echo

# .env presence + key parts
if [ -f .env ]; then
  pass ".env exists"
  if grep -q "^ANTHROPIC_API_KEY=sk-ant-" .env; then
    pass "ANTHROPIC_API_KEY looks valid"
  else
    fail "ANTHROPIC_API_KEY missing or malformed"
  fi
else
  fail ".env missing in $INSTALL_DIR"
fi

echo

# Container status
EXPECTED=(server frontend desktop guacd guacamole guacamole-db)
for c in "${EXPECTED[@]}"; do
  STATUS=$(docker inspect --format='{{.State.Status}}' "openagent-$c" 2>/dev/null || echo "missing")
  case "$STATUS" in
    running) pass "container openagent-$c: $STATUS" ;;
    missing) fail "container openagent-$c: not found (run 'docker compose up -d')" ;;
    *)       fail "container openagent-$c: $STATUS" ;;
  esac
done

echo

# API health
PORT=$(grep -E '^PORT=' .env 2>/dev/null | cut -d= -f2 | head -1)
PORT=${PORT:-3000}
if curl -fsS "http://localhost:$PORT/api/health" >/dev/null 2>&1; then
  pass "API /api/health responds on :$PORT"
else
  fail "API /api/health unreachable on :$PORT"
fi

# Frontend reachable
FE_PORT=$(grep -E '^FRONTEND_PORT=' .env 2>/dev/null | cut -d= -f2 | head -1)
FE_PORT=${FE_PORT:-8000}
if curl -fsS "http://localhost:$FE_PORT/" >/dev/null 2>&1; then
  pass "Frontend reachable on :$FE_PORT"
else
  fail "Frontend unreachable on :$FE_PORT"
fi

# Anthropic API reachable from this host
if curl -sS -m 5 -o /dev/null -w "%{http_code}" https://api.anthropic.com | grep -q '^[2345]'; then
  pass "Anthropic API reachable"
else
  warn "Anthropic API unreachable (network?)"
fi

# Disk space
FREE_GB=$(df -BG "$INSTALL_DIR" | awk 'NR==2{gsub("G","",$4); print $4}')
if [ -n "$FREE_GB" ] && [ "$FREE_GB" -gt 5 ]; then
  pass "Disk space: ${FREE_GB}G free"
else
  warn "Disk space low: ${FREE_GB:-?}G free"
fi

# Memory
MEM_FREE_MB=$(free -m | awk '/^Mem:/{print $7}')
if [ "$MEM_FREE_MB" -gt 500 ]; then
  pass "Memory: ${MEM_FREE_MB}MB available"
else
  warn "Memory low: ${MEM_FREE_MB}MB available"
fi

echo
echo -e "${CYAN}─────────────────────────────────────────────${NC}"
if [ "$FAILS" -eq 0 ]; then
  echo -e "${GREEN}${BOLD}All checks passed.${NC}"
else
  echo -e "${RED}${BOLD}$FAILS check(s) failed.${NC} See 'docker compose logs' for details."
  exit 1
fi
