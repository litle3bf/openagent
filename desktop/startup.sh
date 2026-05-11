#!/usr/bin/env bash
# Boot order: Xvfb → Fluxbox → xcompmgr → x11vnc
set -e

DISPLAY="${DISPLAY:-:1}"
SCREEN_WIDTH="${SCREEN_WIDTH:-1920}"
SCREEN_HEIGHT="${SCREEN_HEIGHT:-1080}"
SCREEN_DEPTH=24

echo "[desktop] starting Xvfb on $DISPLAY (${SCREEN_WIDTH}x${SCREEN_HEIGHT})"
Xvfb "$DISPLAY" -screen 0 "${SCREEN_WIDTH}x${SCREEN_HEIGHT}x${SCREEN_DEPTH}" -nolisten tcp &
XVFB_PID=$!
sleep 1

export DISPLAY
echo "[desktop] starting Fluxbox"
fluxbox &
FLUX_PID=$!
sleep 1

echo "[desktop] starting xcompmgr"
xcompmgr -c &
COMP_PID=$!

# x11vnc — open VNC on :5900 (no password; Guacamole sits in front of this on the internal docker network)
echo "[desktop] starting x11vnc on port 5900"
exec x11vnc -display "$DISPLAY" -forever -shared -nopw -rfbport 5900 -bg -o /tmp/x11vnc.log

# Keep the container alive
wait "$XVFB_PID"
