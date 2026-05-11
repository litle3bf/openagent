<div align="center">

# OpenAgent

**Self-hosted AI desktop agent. Run an autonomous browser-controlling agent on your own VPS.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Made by](https://img.shields.io/badge/made_by-@litle3bf-purple)](https://instagram.com/litle3bf)

</div>

---

## What is this

OpenAgent gives you a full Linux desktop in your browser, with an AI agent that can control it. You send commands, the agent operates browsers and apps autonomously on a VPS you own.

Built entirely with [Claude Code](https://claude.com/claude-code) and [Lovable](https://lovable.dev).

## Features

- Full Linux desktop accessible via browser (Apache Guacamole)
- Multi-mode AI agent (`research`, `visual`, `coding`, `social`, `quick`)
- Persistent memory across sessions
- Knowledge base directory ready for RAG integration
- Built-in dashboard widgets (tasks, notes, calendar, world clocks)
- Activity logging and per-mode cost tracking
- Prompt caching for ~55% cost reduction on repeated prefixes
- Zero authentication out of the box — it's your VPS, you control access

## Quick install

On a fresh Ubuntu 22.04+ VPS:

```bash
curl -fsSL https://raw.githubusercontent.com/litle3bf/openagent/main/install.sh | sudo bash
```

Answer 5 questions, wait ~10 minutes, done.

## Requirements

- VPS with Ubuntu 22.04+ or Debian 11+
- **Minimum:** 4 GB RAM · 2 vCPU · 30 GB disk
- **Recommended:** 8 GB RAM · 4 vCPU · 50 GB disk
- [Anthropic API key](https://console.anthropic.com/settings/keys)

## Manual install

```bash
git clone https://github.com/litle3bf/openagent.git /opt/openagent
cd /opt/openagent
cp .env.example .env
nano .env  # add your ANTHROPIC_API_KEY
docker compose up -d --build
```

## Architecture

```
┌─────────────────────────────────────────────┐
│ Browser (your laptop)                       │
└────────────────┬────────────────────────────┘
                 │ HTTPS
                 ▼
┌─────────────────────────────────────────────┐
│ VPS                                         │
│ ┌──────────┐   ┌─────────┐   ┌──────────┐   │
│ │ frontend │ → │ server  │ → │ desktop  │   │
│ │  Nginx   │   │  Node   │   │ Xvfb +   │   │
│ │  + SPA   │   │  API    │   │ Chromium │   │
│ └──────────┘   └────┬────┘   └────┬─────┘   │
│                     │             │         │
│                     ▼             ▼         │
│                ┌─────────────────────┐      │
│                │ Apache Guacamole    │      │
│                │ (browser ↔ desktop) │      │
│                └─────────────────────┘      │
└─────────────────────────────────────────────┘
```

Full diagram + lifecycle in [`docs/architecture.md`](docs/architecture.md).

## Documentation

- [Installation](docs/installation.md)
- [Architecture](docs/architecture.md)
- [API reference](docs/api.md)
- [Troubleshooting](docs/troubleshooting.md)

## Useful commands

```bash
# View logs
docker compose logs -f

# Restart all services
docker compose restart

# Update to latest
bash scripts/update.sh

# Health check
bash scripts/doctor.sh

# Backup .env + agent_home + Guacamole DB
bash scripts/backup.sh

# Stop everything
docker compose down

# Full uninstall
bash scripts/uninstall.sh
```

## Contributing

Issues and PRs welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Status

Early development. **Not production ready.** Do not expose to the public internet without authentication in front (Caddy basic-auth, Authelia, etc.).

## License

MIT — see [LICENSE](LICENSE).

## Credits

Created by **Litle 3BF** · Instagram: [@litle3bf](https://instagram.com/litle3bf)

Built with the help of:
- [Claude Code](https://claude.com/claude-code) for backend logic
- [Lovable](https://lovable.dev) for frontend prototyping

---

<div align="center">

If this is useful, star the repo and follow [@litle3bf](https://instagram.com/litle3bf)

</div>
