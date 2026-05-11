# Installation

Two paths: **one-liner installer** (recommended) or **manual**.

## Path 1 — One-liner installer

On a fresh Ubuntu 22.04+ VPS:

```bash
curl -fsSL https://raw.githubusercontent.com/litle3bf/openagent/main/install.sh | sudo bash
```

The script:

1. Detects + installs Docker / Docker Compose / git if missing
2. Asks 5 questions (API key, ports, public host, desktop password, optional integrations)
3. Clones the repo to `/opt/openagent`
4. Writes `.env` (mode 600)
5. Builds the 6 containers
6. Starts the stack
7. Waits for `/api/health` to respond

It's **idempotent** — re-running it on the same VPS pulls latest code and rebuilds.

Logs are written to `/var/log/openagent-install.log`.

## Path 2 — Manual

```bash
# 1. Get the code
git clone https://github.com/litle3bf/openagent.git /opt/openagent
cd /opt/openagent

# 2. Configure
cp .env.example .env
nano .env          # at minimum, set ANTHROPIC_API_KEY

# 3. Build + start
docker compose up -d --build

# 4. Verify
curl http://localhost:3000/api/health
```

## What you get

| Service          | Port  | URL                                     |
|------------------|------:|-----------------------------------------|
| Frontend (SPA)   | 8000  | `http://YOUR_HOST:8000`                 |
| Backend API      | 3000  | `http://YOUR_HOST:3000/api/health`      |
| Guacamole web UI | 8080  | `http://YOUR_HOST:8080/guacamole`       |

Default Guacamole login: `guacadmin` / `guacadmin` — **change immediately on first login**.

## Required: Anthropic API key

OpenAgent talks to Claude via the Anthropic API. You need a key.

1. Sign up at <https://console.anthropic.com>
2. Add billing (a few dollars is enough to get started)
3. Create a key at <https://console.anthropic.com/settings/keys>
4. Paste it when the installer asks, or put it in `.env`:

   ```
   ANTHROPIC_API_KEY=sk-ant-api03-...
   ```

## Recommended: put TLS in front

Nothing in OpenAgent has authentication by default. If you expose ports
publicly, **put auth in front**. The simplest setup is Caddy + basic auth:

```caddyfile
your.domain.com {
  basicauth {
    you JDJhJDEwJEVCNk... # hash via: caddy hash-password
  }
  reverse_proxy localhost:8000
}
```

Or use Authelia / Tailscale Funnel / Cloudflare Access if you want SSO.

## Updating

```bash
cd /opt/openagent
bash scripts/update.sh
```

This does `git pull` + `docker compose build --pull` + `docker compose up -d`.

## Uninstalling

```bash
cd /opt/openagent
bash scripts/uninstall.sh
```

You'll get two confirmation prompts. The script then removes containers,
volumes (including the Guacamole DB), and `/opt/openagent` itself.

Docker is left installed — remove with `apt-get remove docker.io` if you
don't need it for anything else.
