#!/usr/bin/env bash
# OpenAgent installer
# Created by Litle 3BF — @litle3bf
# https://github.com/litle3bf/openagent

set -euo pipefail

# ─── Colors ─────────────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
MAGENTA='\033[0;35m'
BOLD='\033[1m'
DIM='\033[2m'
NC='\033[0m'

LOG_FILE="/var/log/openagent-install.log"
INSTALL_DIR="${INSTALL_DIR:-/opt/openagent}"
REPO_URL="${REPO_URL:-https://github.com/litle3bf/openagent.git}"
REPO_BRANCH="${REPO_BRANCH:-main}"

mkdir -p "$(dirname "$LOG_FILE")"
touch "$LOG_FILE"

# ─── Logging helpers ────────────────────────────────────────────────────────
log()   { echo "[$(date +'%Y-%m-%d %H:%M:%S')] $*" >> "$LOG_FILE"; }
info()  { echo -e "${CYAN}→${NC} $*"; log "INFO  $*"; }
ok()    { echo -e "${GREEN}✓${NC} $*"; log "OK    $*"; }
warn()  { echo -e "${YELLOW}!${NC} $*"; log "WARN  $*"; }
err()   { echo -e "${RED}✗${NC} $*" >&2; log "ERR   $*"; }
fatal() { err "$*"; exit 1; }

spinner() {
  local pid=$1
  local msg=$2
  local chars='⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
  while kill -0 "$pid" 2>/dev/null; do
    for ((i=0; i<${#chars}; i++)); do
      printf "\r${CYAN}${chars:$i:1}${NC} %s" "$msg"
      sleep 0.1
    done
  done
  printf "\r${GREEN}✓${NC} %s\n" "$msg"
}

run_bg() {
  # run_bg "label" "command..."  (logs to install log, shows spinner)
  local msg="$1"; shift
  ("$@" >> "$LOG_FILE" 2>&1) &
  spinner $! "$msg"
}

# ─── Header ─────────────────────────────────────────────────────────────────
clear
cat <<'BANNER'

      ██████╗ ██████╗ ███████╗███╗   ██╗
     ██╔═══██╗██╔══██╗██╔════╝████╗  ██║
     ██║   ██║██████╔╝█████╗  ██╔██╗ ██║
     ██║   ██║██╔═══╝ ██╔══╝  ██║╚██╗██║
     ╚██████╔╝██║     ███████╗██║ ╚████║
      ╚═════╝ ╚═╝     ╚══════╝╚═╝  ╚═══╝
          █████╗  ██████╗ ███████╗███╗   ██╗████████╗
         ██╔══██╗██╔════╝ ██╔════╝████╗  ██║╚══██╔══╝
         ███████║██║  ███╗█████╗  ██╔██╗ ██║   ██║
         ██╔══██║██║   ██║██╔══╝  ██║╚██╗██║   ██║
         ██║  ██║╚██████╔╝███████╗██║ ╚████║   ██║
         ╚═╝  ╚═╝ ╚═════╝ ╚══════╝╚═╝  ╚═══╝   ╚═╝

BANNER
echo -e "${DIM}        Self-hosted AI desktop agent${NC}"
echo
echo -e "${MAGENTA}        Created by Litle 3BF${NC}"
echo -e "${MAGENTA}        Instagram: ${BOLD}@litle3bf${NC}"
echo
echo -e "${DIM}        ─────────────────────────────────${NC}"
echo

# ─── Pre-flight checks ──────────────────────────────────────────────────────
[[ $EUID -eq 0 ]] || fatal "Run as root: sudo bash install.sh"

info "Checking OS..."
if [[ ! -f /etc/os-release ]]; then
  fatal "Unsupported OS (no /etc/os-release)"
fi
. /etc/os-release
if [[ "$ID" != "ubuntu" && "$ID" != "debian" ]]; then
  warn "Tested on Ubuntu/Debian. Your OS: $ID. Continuing at your own risk."
fi
ok "OS: $PRETTY_NAME"

# Minimum RAM check (warn only)
TOTAL_MEM_KB=$(awk '/MemTotal/{print $2}' /proc/meminfo 2>/dev/null || echo 0)
TOTAL_MEM_GB=$((TOTAL_MEM_KB / 1024 / 1024))
if [ "$TOTAL_MEM_GB" -lt 3 ]; then
  warn "Low RAM detected: ${TOTAL_MEM_GB}GB. 4GB+ recommended."
else
  ok "RAM: ${TOTAL_MEM_GB}GB"
fi

# ─── Install Docker if missing ──────────────────────────────────────────────
if ! command -v docker &>/dev/null; then
  info "Installing Docker (via get.docker.com)…"
  run_bg "Installing Docker..." bash -c 'curl -fsSL https://get.docker.com | sh'
  systemctl enable --now docker >> "$LOG_FILE" 2>&1 || true
else
  ok "Docker: $(docker --version | awk '{print $3}' | tr -d ',')"
fi

# Compose plugin
if ! docker compose version &>/dev/null; then
  info "Installing Docker Compose plugin…"
  run_bg "Installing compose plugin..." bash -c 'apt-get update -qq && apt-get install -y -qq docker-compose-plugin'
fi
ok "Docker Compose ready"

# git
if ! command -v git &>/dev/null; then
  run_bg "Installing git..." apt-get install -y -qq git
fi
ok "Git: $(git --version | awk '{print $3}')"

# curl + jq (used by doctor.sh + this script)
for pkg in curl jq; do
  command -v "$pkg" &>/dev/null || apt-get install -y -qq "$pkg" >> "$LOG_FILE" 2>&1
done

# ─── Interactive config ─────────────────────────────────────────────────────
echo
echo -e "${BOLD}Configuration${NC}"
echo -e "${DIM}Answer a few questions to set up your instance${NC}"
echo

# [1/5] Anthropic API Key
echo -e "${BOLD}[1/5]${NC} Anthropic API Key"
echo -e "${DIM}      Get yours at https://console.anthropic.com/settings/keys${NC}"
while true; do
  read -rsp "      › " ANTHROPIC_KEY
  echo
  if [[ "$ANTHROPIC_KEY" =~ ^sk-ant- ]]; then
    break
  fi
  err "      Invalid key. Must start with 'sk-ant-'"
done
ok "API key accepted"
echo

# [2/5] Dashboard port
echo -e "${BOLD}[2/5]${NC} Dashboard (frontend) port"
echo -e "${DIM}      Default: 8000${NC}"
read -rp "      › " FRONTEND_PORT
FRONTEND_PORT=${FRONTEND_PORT:-8000}
ok "Frontend port: $FRONTEND_PORT"

echo
echo -e "${BOLD}      Backend API port"
echo -e "${DIM}      Default: 3000${NC}"
read -rp "      › " API_PORT
API_PORT=${API_PORT:-3000}
ok "API port: $API_PORT"
echo

# [3/5] Public host
echo -e "${BOLD}[3/5]${NC} Public IP or domain"
echo -e "${DIM}      Used to build URLs the browser will hit.${NC}"
echo -e "${DIM}      Press ENTER for 'localhost' (testing only).${NC}"
read -rp "      › " PUBLIC_HOST
PUBLIC_HOST="${PUBLIC_HOST:-localhost}"
ok "Host: $PUBLIC_HOST"
echo

# [4/5] Desktop password
echo -e "${BOLD}[4/5]${NC} Desktop / Guacamole password"
echo -e "${DIM}      Protects the visual desktop. Min 6 characters.${NC}"
while true; do
  read -rsp "      › " DESKTOP_PASS
  echo
  if [[ ${#DESKTOP_PASS} -ge 6 ]]; then
    break
  fi
  err "      Min 6 characters"
done
ok "Password set"
echo

# [5/5] Optional integrations
echo -e "${BOLD}[5/5]${NC} Optional integrations? ${DIM}(residential proxy, captcha solver)${NC}"
read -rp "      Set up now? [y/N] › " EXTRAS
EXTRAS=${EXTRAS:-n}
PROXY_HOST=""; PROXY_PORT=""; PROXY_USER=""; PROXY_PASS=""; CAPTCHA_KEY=""
if [[ "$EXTRAS" =~ ^[Yy]$ ]]; then
  read -rp "      Proxy host (empty to skip): " PROXY_HOST
  if [ -n "$PROXY_HOST" ]; then
    read -rp "      Proxy port: " PROXY_PORT
    read -rp "      Proxy user: " PROXY_USER
    read -rsp "      Proxy pass: " PROXY_PASS; echo
  fi
  read -rsp "      Captcha API key (empty to skip): " CAPTCHA_KEY; echo
fi
ok "Configuration complete"
echo

# ─── Summary + confirm ──────────────────────────────────────────────────────
echo -e "${BOLD}Summary${NC}"
echo -e "  Install dir:   ${CYAN}$INSTALL_DIR${NC}"
echo -e "  Frontend port: ${CYAN}$FRONTEND_PORT${NC}  →  http://$PUBLIC_HOST:$FRONTEND_PORT"
echo -e "  API port:      ${CYAN}$API_PORT${NC}"
echo -e "  Desktop:       ${CYAN}http://$PUBLIC_HOST:8080/guacamole${NC}"
echo
read -rp "Proceed with installation? [Y/n] " CONFIRM
CONFIRM=${CONFIRM:-y}
if [[ ! "$CONFIRM" =~ ^[Yy]$ ]]; then
  echo "Cancelled."
  exit 0
fi
echo

# ─── Clone or update repo ───────────────────────────────────────────────────
# If we're already running from inside the repo, skip the clone.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$SCRIPT_DIR/docker-compose.yml" && -d "$SCRIPT_DIR/server" ]]; then
  info "Running from inside repo: $SCRIPT_DIR"
  INSTALL_DIR="$SCRIPT_DIR"
elif [[ -d "$INSTALL_DIR/.git" ]]; then
  info "Updating existing installation..."
  cd "$INSTALL_DIR"
  run_bg "Pulling latest..." git pull --quiet
else
  info "Cloning $REPO_URL into $INSTALL_DIR..."
  run_bg "Cloning..." git clone --quiet --branch "$REPO_BRANCH" "$REPO_URL" "$INSTALL_DIR"
fi
cd "$INSTALL_DIR"
ok "Repository ready at $INSTALL_DIR"

# ─── Generate .env ──────────────────────────────────────────────────────────
info "Writing .env"
cat > "$INSTALL_DIR/.env" <<ENVEOF
ANTHROPIC_API_KEY=$ANTHROPIC_KEY
PORT=$API_PORT
NODE_ENV=production
CLAUDE_MODEL=claude-haiku-4-5-20251001
MAX_TOKENS=4096
MAX_HISTORY=30
MAX_AGENT_TURNS=20
ALLOWED_ORIGINS=*

DISPLAY=:1
SCREEN_WIDTH=1920
SCREEN_HEIGHT=1080
AGENT_DISPLAY=:1

DESKTOP_PASSWORD=$DESKTOP_PASS
PUBLIC_HOST=$PUBLIC_HOST

VITE_API_URL=http://$PUBLIC_HOST:$API_PORT
VITE_GUACAMOLE_URL=http://$PUBLIC_HOST:8080

BROWSER_LOCALE=pt-BR
BROWSER_TIMEZONE=America/Sao_Paulo
BROWSER_VIEWPORT=1280x800
BROWSER_USE_PROXY=$( [ -n "$PROXY_HOST" ] && echo always || echo never )

PROXY_HOST=$PROXY_HOST
PROXY_PORT=$PROXY_PORT
PROXY_USER=$PROXY_USER
PROXY_PASS=$PROXY_PASS
CAPTCHA_API_KEY=$CAPTCHA_KEY

FRONTEND_PORT=$FRONTEND_PORT
GUACAMOLE_PORT=8080
ENVEOF
chmod 600 "$INSTALL_DIR/.env"
ok ".env written with mode 600"

# ─── Build + start ──────────────────────────────────────────────────────────
echo
info "Building containers (takes 5-10 min on a fresh machine)..."
run_bg "Building..." docker compose build --pull

info "Starting services..."
run_bg "Starting..." docker compose up -d

# ─── Wait for health ────────────────────────────────────────────────────────
info "Waiting for API to come up..."
HEALTHY=0
for i in $(seq 1 45); do
  if curl -fsS "http://localhost:$API_PORT/api/health" >/dev/null 2>&1; then
    HEALTHY=1
    break
  fi
  sleep 2
done
if [ "$HEALTHY" -eq 1 ]; then
  ok "API healthy"
else
  warn "API didn't respond in 90s — check 'docker compose logs server'"
fi

# ─── Success ────────────────────────────────────────────────────────────────
echo
echo -e "${GREEN}${BOLD}"
cat <<'DONE'
   ╔══════════════════════════════════════╗
   ║                                      ║
   ║       Installation Complete          ║
   ║                                      ║
   ╚══════════════════════════════════════╝
DONE
echo -e "${NC}"
echo
echo -e "  ${BOLD}Dashboard:${NC} ${CYAN}http://$PUBLIC_HOST:$FRONTEND_PORT${NC}"
echo -e "  ${BOLD}API:${NC}       ${CYAN}http://$PUBLIC_HOST:$API_PORT${NC}"
echo -e "  ${BOLD}Desktop:${NC}   ${CYAN}http://$PUBLIC_HOST:8080/guacamole${NC}"
echo -e "             ${DIM}(default user: guacadmin / password: guacadmin — change on first login)${NC}"
echo
echo -e "  ${DIM}Useful commands:${NC}"
echo -e "  ${DIM}  cd $INSTALL_DIR${NC}"
echo -e "  ${DIM}  docker compose logs -f${NC}"
echo -e "  ${DIM}  bash scripts/doctor.sh    # health check${NC}"
echo -e "  ${DIM}  bash scripts/update.sh    # pull + rebuild${NC}"
echo -e "  ${DIM}  bash scripts/uninstall.sh # remove everything${NC}"
echo
echo -e "  ${MAGENTA}Made by Litle 3BF · @litle3bf${NC}"
echo
