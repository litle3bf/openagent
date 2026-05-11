# Architecture

## Container topology

```
┌────────────────────────────────────────────────────────────────────┐
│ User's browser                                                      │
└─────────────────┬──────────────────────────┬───────────────────────┘
                  │ HTTPS                    │ WebSocket (Guacamole)
                  ▼                          ▼
       ┌────────────────────┐      ┌─────────────────────────┐
       │ openagent-frontend │      │ openagent-guacamole     │
       │ (nginx + SPA)      │      │ (Tomcat + Guacamole)    │
       │  :8000             │      │  :8080                  │
       └────┬───────────────┘      └────────────┬────────────┘
            │ reverse_proxy /api/* → server     │
            ▼                                   ▼
       ┌────────────────────┐    ┌──────────────────────────┐
       │ openagent-server   │    │ openagent-guacd          │
       │ (Node + Anthropic) │    │ (VNC protocol bridge)    │
       │  :3000             │    └────────────┬─────────────┘
       └────┬───────────────┘                 │ VNC :5900
            │ tool dispatch                   │
            │ (Playwright + Chromium)         ▼
            └─────────────────────►  ┌──────────────────────┐
                                     │ openagent-desktop    │
                                     │ Xvfb :1 + Fluxbox    │
                                     │ + xcompmgr + x11vnc  │
                                     │ + Google Chrome      │
                                     └──────────────────────┘

                                ┌──────────────────────────┐
                                │ openagent-guac-db (PG15) │
                                │  (Guacamole config only) │
                                └──────────────────────────┘
```

## Six containers, one Docker network

| Container               | Role                                              | Exposed |
|-------------------------|---------------------------------------------------|--------:|
| `openagent-frontend`    | Nginx serving the React SPA + reverse-proxy `/api` | 8000   |
| `openagent-server`      | Express API, agent loop, tool dispatch             | 3000   |
| `openagent-desktop`     | Headless Linux desktop (X11 + Chromium)            | —      |
| `openagent-guacd`       | VNC ↔ Guacamole protocol bridge                    | —      |
| `openagent-guacamole`   | Web UI for the desktop                             | 8080   |
| `openagent-guac-db`     | PostgreSQL — Guacamole config (users, connections) | —      |

All six share a private Docker bridge network called `openagent`. Only
frontend, API, and Guacamole are exposed to the host.

## Request lifecycle (`POST /api/chat`)

```
   user types a message
        │
        ▼
   ┌────────────────────────────────────────────────┐
   │ router.selectMode()                            │
   │  1. body.mode? (forced)                        │
   │  2. /command prefix                            │
   │  3. heuristic regex (free)                     │
   │  4. Haiku classifier fallback (~$0.0002)       │
   │  5. default                                    │
   └────────────────────┬───────────────────────────┘
                        │
                        ▼
   ┌────────────────────────────────────────────────┐
   │ modes.getMode(name)                            │
   │  → { model, max_tokens, max_turns,             │
   │      allowed_tools, system_extra }             │
   └────────────────────┬───────────────────────────┘
                        │
                        ▼
   ┌────────────────────────────────────────────────┐
   │ Agent loop (streamed via SSE)                  │
   │  - system = SYSTEM_BASE + system_extra (cached)│
   │  - tools = TOOLS ∩ mode.allowed_tools          │
   │  - per turn: model streams → if tool_use →     │
   │              dispatch → result → next turn     │
   │  - stops on: end_turn / max_turns / paused /   │
   │              15-min hard timeout               │
   └────────────────────┬───────────────────────────┘
                        │
                        ▼
                  activity.log (JSONL)
```

## Modes

| Mode      | Model        | Tools available                                     |
|-----------|--------------|-----------------------------------------------------|
| `quick`   | haiku-4-5    | (none)                                              |
| `research`| haiku-4-5    | bash, browser_open/read/eval, remember, workspace_* |
| `visual`  | sonnet-4-6   | all browser_*, desktop_screenshot, bash, workspace_*|
| `coding`  | sonnet-4-6   | bash, remember, workspace_add_task                  |
| `social`  | sonnet-4-6   | browser_*, bash, remember, workspace_*              |
| `default` | haiku-4-5    | all                                                 |

Definitions: `server/src/modes.js`. Authoring guide: see [modes.md](modes.md) (TODO).

## Persistence

State lives in `./agent_home/` on the host (bind-mounted into the server container as `/app/agent_home`):

```
agent_home/
├── .notes.md              durable notes (injected into system prompt)
├── memory/
│   └── conversations/     Haiku-summarized session digests
├── sessions/CURRENT/      scratch state for the current chat
├── knowledge/             RAG corpus (placeholder; integration WIP)
├── screenshots/           manual + tool-captured PNGs
├── metrics/
│   ├── activity.log       JSONL — every tool call + chat turn
│   ├── timeouts.log       sessions killed by watchdog
│   └── cache.log          prompt-cache effectiveness samples
└── workspace/
    ├── tasks.json
    ├── notes.json
    ├── events.json
    └── timezones.json
```

Everything except code is `.gitignore`d.

## Caching

System prompt + mode extras + tool definitions are marked with
`cache_control: { type: "ephemeral" }`. Subsequent turns within a 5-minute
window read those prefixes at ~10% the input rate.

Measured savings on mixed 5-mode workloads: **~55%** vs. no caching.

`GET /api/stats/today` returns aggregated cost and savings.

## Key source files

| File | Role |
|------|------|
| `server/src/server.js`    | Express app, agent loop, all routes |
| `server/src/router.js`    | 4-layer mode classifier |
| `server/src/modes.js`     | Mode registry |
| `server/src/browser.js`   | Playwright + DOM browser tools |
| `server/src/workspace.js` | In-memory cache + debounced JSON writes |
| `server/src/activity.js`  | JSONL log + cost estimation |
| `frontend/src/main.tsx`   | SPA entry |
| `frontend/src/routes/`    | TanStack Router file-based routes |
| `desktop/startup.sh`      | Xvfb / Fluxbox / x11vnc boot order |
| `docker-compose.yml`      | 6-container topology |
| `install.sh`              | One-liner installer |
