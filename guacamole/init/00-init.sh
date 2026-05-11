#!/usr/bin/env bash
# Generated from the guacamole/guacamole image on first DB init.
# Run schema, then seed the VNC connection so the user has one to click on.
set -e

# Schema comes from the Guacamole image
docker run --rm guacamole/guacamole:latest /opt/guacamole/bin/initdb.sh --postgresql >/tmp/_schema.sql 2>/dev/null || true
if [ -f /tmp/_schema.sql ]; then
  psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /tmp/_schema.sql
fi

# Seed a default VNC connection
psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<SQL
INSERT INTO guacamole_connection (connection_name, protocol)
VALUES ('OpenAgent Desktop', 'vnc')
ON CONFLICT DO NOTHING;
SQL
