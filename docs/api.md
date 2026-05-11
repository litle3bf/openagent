# API reference

All endpoints are served by the `server` container on port `3000` (also
proxied at `/api/*` through the frontend container on port `8000`).

CORS is wide-open by default (`ALLOWED_ORIGINS=*`). Tighten it in `.env`
before exposing publicly.

## Chat

### `POST /api/chat`

Streamed conversation with the agent. Server-Sent Events.

**Request**

```json
{
  "message": "abre google.com e me diz o título",
  "mode": "visual",
  "history": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ],
  "images": [
    { "type": "base64", "media_type": "image/png", "data": "..." }
  ]
}
```

| Field    | Type   | Notes                                                       |
|----------|--------|-------------------------------------------------------------|
| message  | string | Required.                                                   |
| mode     | string | Optional. `quick \| research \| visual \| coding \| social \| default`. |
| history  | array  | Optional. Previous messages for context.                    |
| images   | array  | Optional. Attached to the user turn.                        |

**Response** — `text/event-stream`. Event types:

| Event         | Payload                                              |
|---------------|------------------------------------------------------|
| `mode`        | `{ mode, source, model, tools }`                     |
| `text`        | `{ delta: "..." }` — incremental text                |
| `tool_use`    | `{ id, name, input }`                                |
| `tool_run`    | `{ id, command }`                                    |
| `tool_result` | `{ id, output, exit_code }`                          |
| `stop_reason` | `{ reason, turn, has_tools }`                        |
| `paused`      | `{ reason }`                                         |
| `resumed`     | `{ ok: true }`                                       |
| `usage`       | `{ input, output, cache_create, cache_read }`        |
| `done`        | `{ ok, exit_reason, mode, model, cost_usd, ... }`    |
| `suggestions` | `{ items: [{ label, prompt }] }`                     |

**Example**

```bash
curl -N -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"lista arquivos em /","mode":"coding"}'
```

### `POST /api/chat/clear`

No-op confirmation. The server is stateless; the client owns history.

## Agent control

| Method | Path                          | Body / response                                |
|--------|-------------------------------|------------------------------------------------|
| POST   | `/api/agent/pause`            | `{ ok: true }` — creates `/tmp/agent-paused`   |
| POST   | `/api/agent/resume`           | `{ ok: true }` — removes the flag              |
| GET    | `/api/agent/status`           | `{ paused, modes, default_model }`             |
| POST   | `/api/desktop/screenshot`     | `{ ok, file }` — PNG saved to screenshots/     |

When paused, any in-flight `/api/chat` finishes the current tool call, then
waits up to 5 minutes for the flag to be cleared before the next turn.

## Activity + stats

### `GET /api/activity?limit=N`

Returns the last `N` entries (max 1000, default 100) from `metrics/activity.log`.

```json
[
  { "timestamp": 1715350001500, "type": "chat_turn",
    "description": "coding/sonnet turn 1", "mode": "coding",
    "cost_usd": 0.0042, "cache_savings_usd": 0.0029,
    "usage": { "input_tokens": 200, "output_tokens": 80,
               "cache_read_input_tokens": 1800 } }
]
```

### `GET /api/stats/today`

Aggregated for the current local day.

```json
{
  "actions": 27,
  "cost_usd": 0.142,
  "cache_savings_usd": 0.081,
  "active_hours": 1.4,
  "by_mode": {
    "coding": { "count": 10, "cost_usd": 0.083 }
  },
  "window": { "from": "2026-05-10T00:00:00.000Z" }
}
```

### `GET /api/health`

Liveness probe.

```json
{ "ok": true, "version": "0.1.0", "model": "claude-haiku-4-5-20251001" }
```

## Memory

### `POST /api/memory/save-session`

Generates a Haiku summary and appends to `memory/conversations/INDEX.md`.

```json
{ "history": [ ... ], "title": "investigating proxy latency" }
```

## Files

| Method  | Path                              | Notes                              |
|---------|-----------------------------------|------------------------------------|
| GET     | `/api/files?path=...`             | List directory                     |
| GET     | `/api/files/content?path=...`     | Read text file (UTF-8)             |
| GET     | `/api/files/download?path=...`    | Binary download                    |
| POST    | `/api/files/upload`               | `multipart/form-data` with `file`  |
| POST    | `/api/files/rename`               | `{ from, to }`                     |
| DELETE  | `/api/files?path=...`             | Delete                             |
| POST    | `/api/files/open-in-desktop`      | `{ path }` — xdg-open in desktop   |

All paths are constrained to `$AGENT_HOME` for safety.

## Workspace

In-memory cache + debounced writes. ETags supported for conditional GETs.

### Tasks
| Method  | Path                                  | Body                              |
|---------|---------------------------------------|-----------------------------------|
| GET     | `/api/workspace/tasks`                |                                   |
| POST    | `/api/workspace/tasks`                | `{ text, done? }`                 |
| DELETE  | `/api/workspace/tasks/:id`            |                                   |
| POST    | `/api/workspace/tasks/reorder`        | `{ order: [id, ...] }`            |

### Notes
| Method | Path                       | Body                            |
|--------|----------------------------|---------------------------------|
| GET    | `/api/workspace/notes`     |                                 |
| PUT    | `/api/workspace/notes`     | `{ text: "..." }` (max 50 000 B)|

### Events
| Method  | Path                              | Body                                  |
|---------|-----------------------------------|---------------------------------------|
| GET     | `/api/workspace/events`           |                                       |
| POST    | `/api/workspace/events`           | `{ title, when, notes? }`             |
| DELETE  | `/api/workspace/events/:id`       |                                       |

### Timezones
| Method | Path                              | Body                                  |
|--------|-----------------------------------|---------------------------------------|
| GET    | `/api/workspace/timezones`        |                                       |
| PUT    | `/api/workspace/timezones`        | `{ cities: ["São Paulo", "Tokyo"] }`  |

## Errors

All errors return JSON:

```json
{ "ok": false, "error": "human-readable message", "code": "OPTIONAL_CODE" }
```
