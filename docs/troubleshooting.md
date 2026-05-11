# Troubleshooting

Common issues and fixes. First step is always:

```bash
bash scripts/doctor.sh
```

…which checks Docker, containers, API health, disk, RAM, and the Anthropic API.

## `bash scripts/doctor.sh` reports a missing container

```bash
cd /opt/openagent
docker compose up -d
docker compose ps
```

If a container keeps restarting, check its logs:

```bash
docker compose logs server --tail=100
```

## API returns 500 on every request

Almost always a missing or wrong `ANTHROPIC_API_KEY`.

```bash
grep ANTHROPIC .env
docker compose exec server printenv ANTHROPIC_API_KEY
```

If the env var isn't visible inside the container:

```bash
docker compose down
docker compose up -d
```

## Browser tools time out or return blank screenshots

The desktop container needs to be running. Check:

```bash
docker compose logs desktop --tail=50
docker compose exec server bash -c 'DISPLAY=:1 xdpyinfo | head -5'
```

If you see "unable to open display", the desktop container hasn't booted
(or x11vnc crashed). Restart it:

```bash
docker compose restart desktop
```

## Guacamole shows "no connections" on first load

The schema seeding sometimes races on first boot. Reset:

```bash
docker compose down
docker volume rm openagent_guac-db-data
docker compose up -d
```

Then log in (default `guacadmin` / `guacadmin`) and click **Settings →
Connections** to verify the "OpenAgent Desktop" entry exists. If not, create
one manually:

- Protocol: VNC
- Hostname: `desktop`
- Port: `5900`

## Out of memory during scraping

Chrome is heavy. If you see OOM kills (`dmesg | grep -i kill`), the desktop
or server container is RAM-constrained. Options:

1. Upgrade VPS RAM (8 GB+ for any non-trivial scraping)
2. Pause the agent between sessions: `curl -X POST http://localhost:3000/api/agent/pause`
3. Restart the desktop container periodically: `docker compose restart desktop`

## "`xterm &` hangs the agent"

Known issue. Background GUI commands inherit stdio, so the bash child's
`close` event doesn't fire. Workaround:

```bash
xterm </dev/null >/dev/null 2>&1 &
```

The agent's `bash` tool already handles `chrome &` correctly; this is only
an issue when **you** type a `&` command in a manual `/api/chat` test.

## Frontend builds but can't reach the API

Check that the frontend container has the right build args baked in:

```bash
docker compose exec frontend env | grep VITE_
```

Vite env vars are baked in at build time, not runtime. If you changed
`VITE_API_URL` after the first build, rebuild:

```bash
docker compose build --no-cache frontend
docker compose up -d frontend
```

## Container fails to build: "no space left on device"

```bash
docker system prune -af --volumes
```

Be careful — this removes **all** unused Docker data including volumes from
projects you may want to keep.

## Anthropic returns 429 (rate limit)

You're hitting your account's rate limit. Wait 60 seconds or raise the
limit at <https://console.anthropic.com/settings/limits>.

## How do I add my own SSL/TLS?

Put Caddy in front:

```caddyfile
your.domain.com {
  reverse_proxy localhost:8000
}

desktop.your.domain.com {
  reverse_proxy localhost:8080
}
```

Caddy provisions Let's Encrypt certs automatically.

## Where are logs?

| What                 | Where                                                |
|----------------------|------------------------------------------------------|
| Container logs       | `docker compose logs <service>`                      |
| Installer log        | `/var/log/openagent-install.log`                     |
| Agent activity       | `agent_home/metrics/activity.log` (JSONL)            |
| Watchdog timeouts    | `agent_home/metrics/timeouts.log`                    |

## I broke something — how do I reset?

```bash
cd /opt/openagent
docker compose down -v        # delete containers + volumes
rm -rf agent_home/sessions agent_home/metrics
docker compose up -d --build
```

If even that doesn't work, full nuke:

```bash
bash scripts/uninstall.sh     # asks for two confirmations
curl -fsSL https://raw.githubusercontent.com/litle3bf/openagent/main/install.sh | sudo bash
```

## I want to file an issue

Include:

- `docker compose ps`
- `docker compose logs --tail=200 server`
- The output of `bash scripts/doctor.sh`
- What command you ran and what you expected vs. what happened

Open the issue at <https://github.com/litle3bf/openagent/issues>.
