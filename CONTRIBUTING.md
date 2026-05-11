# Contributing

Issues and PRs welcome.

## Local setup

```bash
git clone https://github.com/litle3bf/openagent.git
cd openagent
cp .env.example .env
# add your ANTHROPIC_API_KEY
docker compose up -d --build
```

For backend-only iteration without rebuilding the Docker image:

```bash
cd server
npm install
node src/server.js
```

For frontend-only iteration:

```bash
cd frontend
npm install
npm run dev
# Vite proxies /api → http://localhost:3000 (override with VITE_API_URL)
```

## Code style

- Prettier for JS/TS (config in `frontend/.prettierrc`)
- 2-space indent everywhere
- No emojis in code or comments
- Comments explain **why**, not what
- Keep dependencies minimal — justify new ones in the PR

## Pull requests

1. Fork and create a topic branch (`feat/...`, `fix/...`)
2. One logical change per PR
3. Update `docs/` if user-facing behavior changes
4. Run `bash scripts/doctor.sh` before submitting
5. PR description: what changed, why, how to verify

## Reporting issues

Please include:

- OpenAgent commit (`git rev-parse HEAD`)
- `docker compose ps` output
- Relevant logs (`docker compose logs server` etc.)
- Steps to reproduce
