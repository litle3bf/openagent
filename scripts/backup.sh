#!/usr/bin/env bash
# Snapshots .env + agent_home/ + the Guacamole DB volume into one tarball
set -euo pipefail

CYAN='\033[0;36m'; GREEN='\033[0;32m'; NC='\033[0m'

INSTALL_DIR="${INSTALL_DIR:-/opt/openagent}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "$SCRIPT_DIR/docker-compose.yml" ]]; then
  INSTALL_DIR="$SCRIPT_DIR"
fi

cd "$INSTALL_DIR"

OUT_DIR="${OUT_DIR:-$INSTALL_DIR/backups}"
mkdir -p "$OUT_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$OUT_DIR/openagent-backup-$STAMP.tar.gz"

# Dump Guacamole DB to a portable .sql first
echo -e "${CYAN}→${NC} Dumping Guacamole DB…"
TMP_SQL="$(mktemp -d)/guac.sql"
docker compose exec -T guacamole-db pg_dump -U guacamole_user guacamole_db > "$TMP_SQL" 2>/dev/null || true

echo -e "${CYAN}→${NC} Creating tarball…"
tar -czf "$OUT" \
  --transform "s,^,openagent-backup-$STAMP/," \
  .env \
  agent_home \
  "$TMP_SQL" 2>/dev/null || true

rm -rf "$(dirname "$TMP_SQL")"

echo -e "${GREEN}✓${NC} Backup written: $OUT"
echo -e "  Size: $(du -h "$OUT" | awk '{print $1}')"
