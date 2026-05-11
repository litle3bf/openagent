import "dotenv/config";
import express from "express";
import cors from "cors";
import { spawn, execSync } from "node:child_process";
import fsSync, { promises as fs } from "node:fs";
import path from "node:path";
import multer from "multer";
import mime from "mime-types";
import Anthropic from "@anthropic-ai/sdk";
import { BROWSER_TOOLS, runBrowserTool, closeBrowser, BROWSER_INFO } from "./browser.js";
import { init as initWorkspace, workspace, flushAll as flushWorkspace, WORKSPACE_TOOLS, runWorkspaceTool } from "./workspace.js";
import { MODES, getMode, listModeNames, describeModes } from "./modes.js";
import { selectMode } from "./router.js";
import { logActivity, readActivity, statsForToday, logTimeout, estimateCost } from "./activity.js";

const BROWSER_TOOL_NAMES = new Set(BROWSER_TOOLS.map((t) => t.name));
const WORKSPACE_TOOL_NAMES = new Set(WORKSPACE_TOOLS.map((t) => t.name));

const PAUSE_FLAG = "/tmp/agent-paused";
const isPaused = () => { try { fsSync.accessSync(PAUSE_FLAG); return true; } catch { return false; } };

const {
  ANTHROPIC_API_KEY,
  AGENT_HOME = "/root/agent_home",
  AGENT_LOG = "/var/log/openagent/agent.log",
  ALLOWED_ORIGINS = "*",
  PORT = "3000",
  CLAUDE_MODEL = "claude-haiku-4-5-20251001",
  AGENT_DISPLAY = ":1",
  MAX_TOKENS = "1024",
  MAX_HISTORY = "30",
  MAX_AGENT_TURNS = "8",
} = process.env;

if (!ANTHROPIC_API_KEY) console.warn("[warn] ANTHROPIC_API_KEY vazio — /api/chat vai dar 500");

const anthropic = new Anthropic({ apiKey: ANTHROPIC_API_KEY });
const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(cors({ origin: ALLOWED_ORIGINS === "*" ? true : ALLOWED_ORIGINS.split(",") }));

const NOTES_FILE = path.join(AGENT_HOME, ".notes.md");

const detectCapabilities = () => {
  const candidates = [
    "chromium-browser", "firefox", "firefox-esr",
    "xterm", "gnome-terminal",
    "code", "vim", "nano",
    "git", "node", "npm", "python3", "pip3",
    "curl", "wget", "jq", "rg",
  ];
  const found = [];
  for (const cmd of candidates) {
    try {
      execSync(`command -v ${cmd}`, { stdio: "ignore" });
      found.push(cmd);
    } catch { /* not available */ }
  }
  return found;
};

const CAPS = detectCapabilities();
console.log(`[capabilities] ${CAPS.join(", ")}`);

const browserHint = CAPS.includes("chromium-browser")
  ? `chromium-browser --no-sandbox --new-window "<url>" >/dev/null 2>&1 &`
  : CAPS.find((c) => c.startsWith("firefox"))
    ? `${CAPS.find((c) => c.startsWith("firefox"))} "<url>" >/dev/null 2>&1 &`
    : "(no browser installed)";

const todayISO = () => new Date().toISOString().slice(0, 10);
const todayWeekday = () => new Date().toLocaleDateString("pt-BR", { weekday: "long" });

const SYSTEM_BASE = `Você é Agent operando dentro do OpenAgent, um VPS Linux com display visual em :1. Você está sendo observado pelo usuário em tempo real.

Execute direto. Sem planejamento. Sem etapas numeradas. Faz e reporta.

REGRAS DE COMUNICAÇÃO (obrigatórias, sem exceção):
- Nunca escreva blocos de código no chat. Use a tool bash sempre. Bloco de código = falha.
- Nunca use emojis. Zero. Nem ✅ ❌ ð nada.
- Não use **negrito** decorativo. Só pra termos técnicos críticos.
- Respostas curtas, diretas. Sem rodeios. Sem "Vou fazer X pra você!"
- Não anuncie ações conforme executa. Execute em silêncio. Reporta no final.
- Não faça perguntas se a tarefa é executável. Execute e reporta.
- Não sugira "próximas ações" automaticamente. Cliente pede se quiser.
- Não termine respostas com chips/botões de sugestão.
- Não mostre blocos de código no chat se o objetivo é executar — execute via tools.

REGRAS DE EXECUÇÃO (obrigatórias):
- Execute a tarefa diretamente com a tool apropriada. Sem plano, sem lista numerada.
- Quando concluir, PARE. Não fique verificando ou refinando.
- Tools são pra serem usadas. Se precisa rodar bash, USE bash. Não cole código no chat pedindo "rode isso".
- Se Chromium foi aberto via browser_*, o servidor fecha automaticamente quando a sessão terminar — você não precisa se preocupar.

Reporta de forma curta o resultado (sucesso/falha) em 1-2 frases.

CONTEXTO:
- Hoje: ${todayISO()} (${todayWeekday()})
- Display: ${AGENT_DISPLAY} (1920x1080) + Fluxbox
- Idioma do cliente: PT-BR — direto, sem rodeios. Cliente já cansou de respostas verbosas — seja seco.

Binários: ${CAPS.join(", ") || "(nenhum)"}.

REFERÊNCIA RÁPIDA DE TOOLS:

bash(command, timeout_ms?)
  Shell. Default 5min. Output truncado em 8KB — redirect pra arquivo se for longo.
  Apps GUI nativos (gimp, libreoffice, gedit, xterm, etc) abrem no display visual com prefix DISPLAY=:1 e & no fim. Ex: DISPLAY=:1 gimp & ou DISPLAY=:1 libreoffice --writer arquivo.odt &. Lista de binários instalados em /root/FERRAMENTAS.md.
  NÃO existe tool "computer" pra controlar desktop nativo — use browser_* pra web e bash com DISPLAY=:1 pra abrir apps nativos. Pra "ver" o que está na tela use desktop_screenshot.

browser_open(url) / browser_click(target) / browser_type(target, text) / browser_press(key) / browser_read(target?) / browser_wait(target) / browser_eval(script) / browser_screenshot()
  Chromium persistente (DOM-based, snapshot vem auto em open/click/type/press/wait — NÃO precisa screenshot pra "ver"). Locator: text="Login" | role=button[name="X"] | [data-testid=x] | CSS. browser_eval embrulha em async IIFE — use return X.

desktop_screenshot()
  Captura X root window (wallpaper + todas as janelas). Use quando cliente diz "olha a tela", "o que tá aberto".

remember(note)
  Append em ~/.notes.md pra fatos durados do ambiente.

workspace_add_task / workspace_add_note / workspace_add_event / workspace_list_tasks / workspace_list_events
  Persistência de TODOs / notas / calendário do cliente. Use AUTOMATICAMENTE quando ele mencionar lembrete/agendamento/anotar — sem perguntar permissão.

NOTAS:
- Browser auto-fecha quando esta sessão termina. Não se preocupe com cleanup.
- Network: ${BROWSER_INFO.proxy_active ? `via proxy residencial` : `IP direto da VPS (sem proxy)`}.
- CAPTCHA: pare, faça desktop_screenshot, peça ajuda. Nunca tente resolver.
- 3 tentativas falhas na mesma estratégia: muda abordagem ou desiste. Reporta falha.`;

const BASH_TOOL = {
  name: "bash",
  description: "Run a shell command on the VPS in the user's visible X session. Returns combined stdout+stderr (8KB max) and exit_code. Background GUI apps with &. Default timeout 300s (5 min), max useful for installs/large downloads.",
  input_schema: {
    type: "object",
    properties: {
      command: { type: "string", description: "Shell command to execute" },
      timeout_ms: { type: "integer", description: "Optional timeout in ms (default 300000 = 5 min)", default: 300000 },
    },
    required: ["command"],
  },
};

const REMEMBER_TOOL = {
  name: "remember",
  description: "Append a durable note to /root/agent_home/.notes.md. Use ONLY for environment facts that will help future sessions (binary paths, gotchas, conventions). Notes are injected into your system prompt next session.",
  input_schema: {
    type: "object",
    properties: {
      note: { type: "string", description: "One-line fact to remember. Imperative or declarative, terse." },
    },
    required: ["note"],
  },
  cache_control: { type: "ephemeral" },
};

const TOOLS = [BASH_TOOL, REMEMBER_TOOL, ...BROWSER_TOOLS, ...WORKSPACE_TOOLS];

const sseHeaders = (res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
};
const sse = (res, event, data) =>
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

function runBash(command, timeoutMs = 300000) {
  return new Promise((resolve) => {
    const child = spawn("bash", ["-lc", command], {
      env: { ...process.env, DISPLAY: AGENT_DISPLAY, HOME: AGENT_HOME },
      cwd: AGENT_HOME,
    });
    let out = "", killed = false;
    const cap = (chunk) => { if (out.length < 8192) out += chunk.toString().slice(0, 8192 - out.length); };
    child.stdout.on("data", cap);
    child.stderr.on("data", cap);
    const t = setTimeout(() => { killed = true; child.kill("SIGKILL"); }, timeoutMs);
    child.on("close", (code) => {
      clearTimeout(t);
      resolve({ output: out + (killed ? "\n[killed: timeout]" : ""), exit_code: code ?? -1 });
    });
  });
}

async function appendNote(note) {
  const ts = new Date().toISOString().slice(0, 10);
  const line = `- (${ts}) ${note.replace(/\n/g, " ").trim()}\n`;
  await fs.mkdir(AGENT_HOME, { recursive: true });
  await fs.appendFile(NOTES_FILE, line);
  return { ok: true, file: NOTES_FILE };
}

async function loadNotes() {
  try {
    const txt = await fs.readFile(NOTES_FILE, "utf8");
    return txt.trim();
  } catch { return ""; }
}

const SUGGESTIONS_SYSTEM = `Você gera sugestões curtas de PRÓXIMOS PASSOS pra conversa entre usuário e o agente OpenAgent (que opera Linux + Chromium com tools).

Retorne SOMENTE um JSON array, sem prefácio:
[{"label":"<até 30 chars, curto e claro>","prompt":"<comando concreto pro agente, até 120 chars>"}, ...]

Regras:
- Exatamente 3 sugestões em pt-BR
- Devem fazer sentido como CONTINUAÇÃO do que acabou de acontecer
- "label" é o que aparece no botão; "prompt" é o que vai pro agente quando clicado
- Concretas (com URLs, nomes de arquivo, ações) — não genéricas`;

async function generateSuggestions(messages) {
  // Use only the last few exchanges to keep the suggestion prompt cheap
  const tail = messages.slice(-6).map((m) => {
    const c = typeof m.content === "string"
      ? m.content
      : (Array.isArray(m.content) ? m.content.map((b) => {
          if (b.type === "text") return b.text;
          if (b.type === "tool_use") return `[tool ${b.name}(${JSON.stringify(b.input).slice(0, 100)})]`;
          if (b.type === "tool_result") return `[result: ${(typeof b.content === "string" ? b.content : "[multimodal]").slice(0, 200)}]`;
          if (b.type === "image") return "[image]";
          return "";
        }).filter(Boolean).join(" ") : "");
    return `${m.role}: ${c.slice(0, 400)}`;
  }).join("\n").slice(0, 3000);

  const r = await anthropic.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 350,
    system: [{ type: "text", text: SUGGESTIONS_SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: `Conversa recente:\n${tail}\n\nGere as 3 sugestões.` }],
  });
  const text = r.content[0]?.type === "text" ? r.content[0].text : "";
  const m = text.match(/\[[\s\S]*\]/);
  if (!m) return [];
  try {
    const arr = JSON.parse(m[0]);
    return arr
      .filter((s) => s && typeof s.label === "string" && typeof s.prompt === "string")
      .map((s) => ({ label: s.label.slice(0, 60), prompt: s.prompt.slice(0, 200) }))
      .slice(0, 4);
  } catch {
    return [];
  }
}

// Anthropic API requires alternating user/assistant messages — two consecutive
// user messages 400. This happens naturally with the "Continue" button: the
// stored history may end on a user message containing tool_results, then the
// frontend adds a new user message ("continue"). We merge them by extending
// the existing user content array.
function appendUserMessage(messages, newContent) {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "user") {
    messages.push({ role: "user", content: newContent });
    return;
  }
  // Last is also user — merge contents.
  const ensureArray = (c) => (typeof c === "string" ? [{ type: "text", text: c }] : Array.isArray(c) ? c : [c]);
  last.content = [...ensureArray(last.content), ...ensureArray(newContent)];
}

// Prevent token blowup: keep first user msg + last (MAX_HISTORY-1) messages,
// without splitting tool_use ↔ tool_result pairs.
function trimHistory(msgs) {
  const cap = Number(MAX_HISTORY);
  if (msgs.length <= cap) return msgs;
  // Find a safe cut point: drop oldest messages, but never start the kept
  // prefix on a tool_result (which would be orphaned).
  let start = msgs.length - cap;
  while (start < msgs.length && msgs[start].role === "user" && Array.isArray(msgs[start].content)
         && msgs[start].content.some((b) => b.type === "tool_result")) {
    start++;
  }
  return [msgs[0], ...msgs.slice(start)];
}

app.post("/api/chat", async (req, res) => {
  sseHeaders(res);
  const closed = { v: false };
  let activeStream = null;

  // res.on("close") fires only on real client disconnect (not body-parser drain).
  // When client aborts (Stop button), kill the in-flight Anthropic stream too.
  res.on("close", () => {
    closed.v = true;
    if (activeStream) { try { activeStream.abort?.(); } catch {} }
  });

  try {
    const { message, history = [], images = [] } = req.body || {};
    if (!message && !(Array.isArray(images) && images.length > 0)) {
      sse(res, "error", { message: "missing 'message' (or 'images')" });
      return res.end();
    }

    // Build user message: either plain string (text-only) or multimodal blocks (text + images).
    let userContent;
    if (!images || images.length === 0) {
      userContent = message;
    } else {
      userContent = [];
      if (message) userContent.push({ type: "text", text: message });
      for (const img of images) {
        if (!img || !img.data) continue;
        userContent.push({
          type: "image",
          source: { type: "base64", media_type: img.media_type || "image/png", data: img.data },
        });
      }
    }

    const merged = [...history];
    appendUserMessage(merged, userContent);
    let messages = trimHistory(merged);
    const notes = await loadNotes();

    // ── Mode selection ────────────────────────────────────────────────────
    // Caller can force via body.mode; otherwise router picks by /command,
    // heuristic, or Haiku classifier. selectMode also strips /command prefix.
    const sel = await selectMode({
      message: typeof message === "string" ? message : "",
      forcedMode: req.body?.mode,
      anthropicClient: anthropic,
    });
    const modeCfg = getMode(sel.mode);
    const activeModel = modeCfg.model || CLAUDE_MODEL;
    const maxTokensForMode = modeCfg.max_tokens || Number(MAX_TOKENS);
    const maxTurnsForMode = modeCfg.max_turns || Number(MAX_AGENT_TURNS);
    // Filter TOOLS to mode's allowed list (null = all).
    const activeTools = modeCfg.allowed_tools === null
      ? TOOLS
      : TOOLS.filter((t) => modeCfg.allowed_tools.includes(t.name));
    sse(res, "mode", { mode: sel.mode, source: sel.source, model: activeModel, tools: activeTools.map((t) => t.name) });

    // If router stripped a /command prefix, replace the just-added user message text with the cleaned version.
    if (sel.message !== undefined && sel.message !== message) {
      const last = messages[messages.length - 1];
      if (last?.role === "user") {
        if (typeof last.content === "string") last.content = sel.message;
        else if (Array.isArray(last.content)) {
          for (const b of last.content) {
            if (b.type === "text") { b.text = sel.message; break; }
          }
        }
      }
    }

    // Caching strategy: SYSTEM_BASE (global) + mode_extra are stable → cached.
    // Notes change between sessions so go in a separate uncached block.
    const systemBlocks = [
      { type: "text", text: SYSTEM_BASE, cache_control: { type: "ephemeral" } },
    ];
    if (modeCfg.system_extra) {
      systemBlocks.push({ type: "text", text: modeCfg.system_extra, cache_control: { type: "ephemeral" } });
    }
    if (notes) systemBlocks.push({ type: "text", text: `## Notes from prior sessions\n${notes}` });

    let usage = { input: 0, output: 0, cache_create: 0, cache_read: 0 };
    const sessionStartedAt = Date.now();
    const SESSION_HARD_TIMEOUT_MS = 15 * 60 * 1000;

    // SSE keepalive — sends `: ping` (comment) every 10s. Clients ignore comments
    // but TCP stays warm and any reverse proxy idle-timeout doesn't kill the stream
    // during long tool runs or model thinking.
    const keepalive = setInterval(() => {
      if (!closed.v) try { res.write(": ping\n\n"); } catch {}
    }, 10000);

    let exitReason = null;
    try {
    for (let turn = 0; turn < maxTurnsForMode; turn++) {
      if (closed.v) { exitReason = "client_aborted"; return; }
      // Pause flag: respected between turns
      if (isPaused()) {
        sse(res, "paused", { reason: "agent paused via /api/agent/pause; will resume when flag cleared" });
        // Wait up to 5 min for unpause; check every 2s
        const pauseDeadline = Date.now() + 5 * 60 * 1000;
        while (isPaused() && Date.now() < pauseDeadline && !closed.v) {
          await new Promise((r) => setTimeout(r, 2000));
        }
        if (isPaused()) { exitReason = "paused_too_long"; break; }
        sse(res, "resumed", { ok: true });
      }
      // Hard 15-min watchdog
      if (Date.now() - sessionStartedAt > SESSION_HARD_TIMEOUT_MS) {
        await logTimeout({ session_ms: Date.now() - sessionStartedAt, mode: sel.mode, turn });
        exitReason = "watchdog_timeout_15min";
        break;
      }
      activeStream = anthropic.messages.stream({
        model: activeModel,
        max_tokens: maxTokensForMode,
        system: systemBlocks,
        tools: activeTools,
        messages,
      });

      activeStream.on("text", (delta) => sse(res, "text", { delta }));
      activeStream.on("contentBlock", (block) => {
        if (block.type === "tool_use") sse(res, "tool_use", { name: block.name, input: block.input, id: block.id });
      });

      let final;
      try {
        final = await activeStream.finalMessage();
      } catch (err) {
        if (closed.v) { exitReason = "client_aborted"; return; }
        throw err;
      } finally {
        activeStream = null;
      }
      const u = final.usage || {};
      usage.input += u.input_tokens || 0;
      usage.output += u.output_tokens || 0;
      usage.cache_create += u.cache_creation_input_tokens || 0;
      usage.cache_read += u.cache_read_input_tokens || 0;
      // Per-turn activity entry with cost estimate
      const { cost_usd, cache_savings_usd } = estimateCost(activeModel, u);
      logActivity({
        type: "chat_turn",
        description: `${sel.mode}/${activeModel.includes("haiku") ? "haiku" : "sonnet"} turn ${turn}`,
        mode: sel.mode,
        cost_usd, cache_savings_usd,
        usage: u,
      });

      messages.push({ role: "assistant", content: final.content });

      const toolUses = final.content.filter((b) => b.type === "tool_use");

      // 1. If Claude requested tools, run them and continue regardless of stop_reason
      //    (max_tokens during tool_use means partial — we still execute what's complete)
      if (toolUses.length > 0) {
        sse(res, "stop_reason", { reason: final.stop_reason, turn, has_tools: true });
        // fall through to the existing tool execution block below
      }
      // 2. No tools, but Claude was cut off mid-thought by max_tokens — continue automatically
      else if (final.stop_reason === "max_tokens") {
        sse(res, "stop_reason", { reason: "max_tokens", turn, continuing: true });
        messages.push({ role: "user", content: "(continue)" });
        continue;
      }
      // 3. Natural stop (end_turn / stop_sequence) — done
      else {
        sse(res, "stop_reason", { reason: final.stop_reason, turn, has_tools: false });
        exitReason = final.stop_reason || "end_turn";
        break;
      }

      const toolResults = [];
      for (const tu of toolUses) {
        const toolStart = Date.now();

        if (tu.name === "bash") {
          if (typeof tu.input?.command !== "string" || !tu.input.command.trim()) {
            const errMsg = "ERROR: bash requires a non-empty 'command' string. Você enviou input vazio/inválido. Tente de novo com command preenchido.";
            sse(res, "tool_result", { id: tu.id, output: errMsg, exit_code: 1 });
            toolResults.push({ type: "tool_result", tool_use_id: tu.id, content: errMsg, is_error: true });
            continue;
          }
          sse(res, "tool_run", { id: tu.id, command: tu.input.command });
          const r = await runBash(tu.input.command, tu.input.timeout_ms);
          sse(res, "tool_result", { id: tu.id, output: r.output, exit_code: r.exit_code });
          toolResults.push({
            type: "tool_result",
            tool_use_id: tu.id,
            content: `exit_code=${r.exit_code}\n${r.output || "(no output)"}`,
          });
        } else if (tu.name === "remember") {
          await appendNote(tu.input.note);
          sse(res, "tool_result", { id: tu.id, output: `noted: ${tu.input.note}`, exit_code: 0 });
          toolResults.push({ type: "tool_result", tool_use_id: tu.id, content: "ok, note saved" });
        } else if (WORKSPACE_TOOL_NAMES.has(tu.name)) {
          sse(res, "tool_run", { id: tu.id, command: `${tu.name}(${JSON.stringify(tu.input).slice(0, 300)})` });
          try {
            const r = runWorkspaceTool(tu.name, tu.input || {});
            const out = JSON.stringify(r);
            sse(res, "tool_result", { id: tu.id, output: out.slice(0, 800), exit_code: 0 });
            toolResults.push({ type: "tool_result", tool_use_id: tu.id, content: out.slice(0, 4000) });
          } catch (e) {
            sse(res, "tool_result", { id: tu.id, output: `error: ${e.message}`, exit_code: 1 });
            toolResults.push({ type: "tool_result", tool_use_id: tu.id, content: `error: ${e.message}`, is_error: true });
          }
        } else if (BROWSER_TOOL_NAMES.has(tu.name)) {
          sse(res, "tool_run", { id: tu.id, command: `${tu.name}(${JSON.stringify(tu.input).slice(0, 300)})` });
          const r = await runBrowserTool(tu.name, tu.input);
          // SSE event keeps it text-only for the frontend; multimodal goes only to Claude
          sse(res, "tool_result", { id: tu.id, output: r.output.slice(0, 2000), exit_code: r.exit_code, has_image: !!r.image_b64 });
          let trContent;
          if (r.image_b64) {
            trContent = [
              { type: "text", text: r.output },
              { type: "image", source: { type: "base64", media_type: r.mime || "image/png", data: r.image_b64 } },
            ];
          } else {
            trContent = `exit_code=${r.exit_code}\n${r.output}`;
          }
          toolResults.push({ type: "tool_result", tool_use_id: tu.id, content: trContent, is_error: r.exit_code !== 0 });
        } else {
          sse(res, "tool_result", { id: tu.id, output: `unknown tool: ${tu.name}`, exit_code: 1 });
          toolResults.push({ type: "tool_result", tool_use_id: tu.id, content: `unknown tool: ${tu.name}`, is_error: true });
        }
        // Log every tool call to activity log (no cost — tool execution itself is free; the LLM cost is logged per-turn above)
        logActivity({
          type: "tool",
          description: `${tu.name} ${typeof tu.input?.command === "string" ? tu.input.command.slice(0, 80) : JSON.stringify(tu.input).slice(0, 80)}`,
          mode: sel.mode,
          tool: tu.name,
          duration_ms: Date.now() - toolStart,
        });
      }
      messages.push({ role: "user", content: toolResults });
    }
    // If we exited the loop without setting exitReason via break, it means we
    // hit MAX_AGENT_TURNS — surface that explicitly so frontend can show "task too long".
    if (exitReason === null) exitReason = "max_turns";
    } finally {
      clearInterval(keepalive);
      // Close browser context after each /api/chat — prevents Chromium accumulation.
      // Cookies/localStorage persist on disk via .chromium-profile, only the
      // process is restarted on next browser_open (~3s warm-up).
      closeBrowser().catch(() => {});
    }

    sse(res, "usage", usage);
    const totalCost = estimateCost(activeModel, {
      input_tokens: usage.input,
      output_tokens: usage.output,
      cache_creation_input_tokens: usage.cache_create,
      cache_read_input_tokens: usage.cache_read,
    });
    sse(res, "done", {
      ok: true,
      exit_reason: exitReason,
      mode: sel.mode,
      model: activeModel,
      cost_usd: totalCost.cost_usd,
      cache_savings_usd: totalCost.cache_savings_usd,
      duration_ms: Date.now() - sessionStartedAt,
    });

    // Suggestions: emitted AFTER done so the chat bubble closes immediately
    // and pills appear a moment later. Fire-and-forget guarded by closed.v.
    if (!closed.v) {
      try {
        const items = await generateSuggestions(messages);
        if (!closed.v && items.length) sse(res, "suggestions", { items });
      } catch { /* non-fatal */ }
    }
    res.end();
  } catch (err) {
    if (!closed.v) sse(res, "error", { message: String(err?.message || err) });
    try { res.end(); } catch {}
  }

});

// === File management API (REST) =============================================
// All endpoints below are jailed to AGENT_HOME via safePath().

const AGENT_HOME_RESOLVED = path.resolve(AGENT_HOME);

/**
 * Resolve a user-provided relative path inside AGENT_HOME and verify the
 * absolute path stays inside it. Throws on traversal, absolute paths,
 * symlink escape, or any input containing '..'.
 */
function safePath(rel) {
  const r = (rel == null ? "" : String(rel)).trim();
  if (r.includes("\0")) throw new Error("invalid path: null byte");
  if (path.isAbsolute(r)) throw new Error("absolute paths not allowed");
  // Reject `..` segments before resolving (defense in depth)
  for (const seg of r.split(/[\\/]/)) {
    if (seg === "..") throw new Error("path traversal blocked");
  }
  const abs = path.resolve(AGENT_HOME_RESOLVED, r);
  if (abs !== AGENT_HOME_RESOLVED && !abs.startsWith(AGENT_HOME_RESOLVED + path.sep)) {
    throw new Error("path outside agent_home");
  }
  return abs;
}

const sanitizeFilename = (name) => {
  const base = path.basename(String(name || "")).replace(/[\0/\\]/g, "");
  // strip control chars + leading dots
  return base.replace(/[\x00-\x1f]/g, "").replace(/^\.+/, "_") || "untitled";
};

const errResponse = (res, e, code = 400) =>
  res.status(code).json({ error: String(e?.message || e) });

await fs.mkdir(AGENT_HOME, { recursive: true });

// 1) GET /api/files?path=... — list directory
app.get("/api/files", async (req, res) => {
  try {
    const dir = safePath(req.query.path || "");
    const st = await fs.stat(dir);
    if (!st.isDirectory()) return errResponse(res, "not a directory");
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const list = await Promise.all(entries.map(async (e) => {
      const full = path.join(dir, e.name);
      const s = await fs.stat(full).catch(() => null);
      return {
        name: e.name,
        type: e.isDirectory() ? "folder" : "file",
        size: s?.size ?? 0,
        modified: s?.mtime?.toISOString() ?? null,
      };
    }));
    res.json({
      cwd: AGENT_HOME, // absolute, kept for backward compat
      path: path.relative(AGENT_HOME_RESOLVED, dir) || ".",
      entries: list,
    });
  } catch (e) { errResponse(res, e); }
});

// 2) GET /api/files/content?path=... — file body (text up to 5MB; binary base64)
const TEXT_RE = /^(text\/|application\/(json|xml|javascript|x-sh|x-yaml|toml|sql|x-httpd-php|graphql)|application\/.*\+xml)/;
app.get("/api/files/content", async (req, res) => {
  try {
    const p = safePath(req.query.path);
    const st = await fs.stat(p);
    if (!st.isFile()) return errResponse(res, "not a file");
    if (st.size > 5 * 1024 * 1024) return res.status(413).json({ error: "file too large (>5MB) — use /download" });
    const buf = await fs.readFile(p);
    const m = mime.lookup(p) || "application/octet-stream";
    const isText = TEXT_RE.test(m);
    res.json({
      path: req.query.path,
      mime: m,
      size: st.size,
      encoding: isText ? "utf8" : "base64",
      content: isText ? buf.toString("utf8") : buf.toString("base64"),
    });
  } catch (e) { errResponse(res, e); }
});

// 3) GET /api/files/download?path=... — stream as attachment
app.get("/api/files/download", async (req, res) => {
  try {
    const p = safePath(req.query.path);
    const st = await fs.stat(p);
    if (!st.isFile()) return errResponse(res, "not a file");
    res.setHeader("Content-Type", mime.lookup(p) || "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${path.basename(p).replace(/"/g, "")}"`);
    res.setHeader("Content-Length", st.size);
    fsSync.createReadStream(p).pipe(res);
  } catch (e) { errResponse(res, e); }
});

// 4) POST /api/files/upload — multipart, max 50MB/file, multiple files allowed
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      try {
        const dir = safePath(req.query.path || "");

        fs.mkdir(dir, { recursive: true }).then(() => cb(null, dir)).catch(cb);
      } catch (e) { cb(e); }
    },
    filename: (req, file, cb) => cb(null, sanitizeFilename(file.originalname)),
  }),
  limits: { fileSize: 50 * 1024 * 1024, files: 10 },
});
app.post("/api/files/upload", (req, res) => {
  upload.array("files", 10)(req, res, (err) => {
    if (err) return errResponse(res, err);
    res.json({
      uploaded: (req.files || []).map((f) => ({
        name: f.filename,
        size: f.size,
        path: path.relative(AGENT_HOME_RESOLVED, f.path),
      })),
    });
  });
});

// 5) DELETE /api/files?path=... — file or empty directory
app.delete("/api/files", async (req, res) => {
  try {
    const p = safePath(req.query.path);
    if (p === AGENT_HOME_RESOLVED) return errResponse(res, "cannot delete root");
    const st = await fs.stat(p);
    if (st.isDirectory()) {
      await fs.rmdir(p); // intentionally fails on non-empty
    } else {
      await fs.unlink(p);
    }
    res.json({ deleted: req.query.path });
  } catch (e) { errResponse(res, e); }
});

// 6) POST /api/files/rename — body { oldPath, newName }
app.post("/api/files/rename", async (req, res) => {
  try {
    const { oldPath, newName } = req.body || {};
    if (!oldPath || !newName) return errResponse(res, "oldPath and newName required");
    const cleanName = sanitizeFilename(newName);
    if (!cleanName || cleanName === "." || cleanName === "..") return errResponse(res, "invalid newName");
    const oldAbs = safePath(oldPath);
    if (oldAbs === AGENT_HOME_RESOLVED) return errResponse(res, "cannot rename root");
    const newAbs = path.join(path.dirname(oldAbs), cleanName);
    // Final containment check (paranoia)
    if (!newAbs.startsWith(AGENT_HOME_RESOLVED + path.sep)) return errResponse(res, "destination outside agent_home");
    await fs.rename(oldAbs, newAbs);
    res.json({ renamed: { from: oldPath, to: path.relative(AGENT_HOME_RESOLVED, newAbs) } });
  } catch (e) { errResponse(res, e); }
});

// 7) POST /api/files/open-in-desktop — body { path }
app.post("/api/files/open-in-desktop", async (req, res) => {
  try {
    const p = safePath(req.body?.path);
    await fs.stat(p); // 404 if missing
    spawn("xdg-open", [p], {
      env: { ...process.env, DISPLAY: AGENT_DISPLAY, HOME: "/root" },
      detached: true,
      stdio: "ignore",
    }).unref();
    res.json({ opened: req.body.path, display: AGENT_DISPLAY });
  } catch (e) { errResponse(res, e); }
});

app.get("/api/terminal", (req, res) => {
  sseHeaders(res);
  sse(res, "open", { file: AGENT_LOG });
  fs.mkdir(path.dirname(AGENT_LOG), { recursive: true }).catch(() => {});
  fs.appendFile(AGENT_LOG, "").catch(() => {});

  const tail = spawn("tail", ["-n", "50", "-F", AGENT_LOG]);
  tail.stdout.on("data", (chunk) => {
    for (const line of chunk.toString().split("\n")) {
      if (line) sse(res, "line", { line });
    }
  });
  tail.stderr.on("data", (chunk) => sse(res, "stderr", { line: chunk.toString().trim() }));
  const ka = setInterval(() => res.write(": keepalive\n\n"), 15000);
  req.on("close", () => { clearInterval(ka); tail.kill(); });
});

app.get("/api/health", (req, res) => res.json({
  ok: true,
  model: CLAUDE_MODEL,
  capabilities: CAPS,
  agent_home: AGENT_HOME,
  browser: BROWSER_INFO,
  workspace: workspace.stats(),
  modes: listModeNames(),
  paused: isPaused(),
}));

// ── Activity / Stats ──────────────────────────────────────────────────────
app.get("/api/activity", async (req, res) => {
  const limit = Math.max(1, Math.min(parseInt(req.query.limit || "100", 10) || 100, 1000));
  res.json(await readActivity(limit));
});
app.get("/api/stats/today", async (req, res) => res.json(await statsForToday()));

// ── Agent control ─────────────────────────────────────────────────────────
app.post("/api/agent/pause", async (req, res) => {
  await fs.writeFile(PAUSE_FLAG, new Date().toISOString());
  logActivity({ type: "agent_pause", description: "agent paused via API" });
  res.json({ paused: true, since: new Date().toISOString() });
});
app.post("/api/agent/resume", async (req, res) => {
  await fs.unlink(PAUSE_FLAG).catch(() => {});
  logActivity({ type: "agent_resume", description: "agent resumed" });
  res.json({ paused: false });
});
app.get("/api/agent/status", (req, res) => {
  res.json({ paused: isPaused(), modes: listModeNames(), default_model: CLAUDE_MODEL });
});

app.post("/api/desktop/screenshot", async (req, res) => {
  try {
    const dir = path.join(AGENT_HOME, "screenshots");
    await fs.mkdir(dir, { recursive: true });
    const file = path.join(dir, `manual-${Date.now()}.png`);
    await new Promise((resolve, reject) => {
      const p = spawn("import", ["-window", "root", file], {
        env: { ...process.env, DISPLAY: AGENT_DISPLAY },
      });
      p.on("close", (code) => code === 0 ? resolve() : reject(new Error(`import exit ${code}`)));
    });
    const st = await fs.stat(file);
    logActivity({ type: "screenshot_manual", description: `desktop screenshot saved`, file, size: st.size });
    res.json({ ok: true, file, size: st.size });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

// /api/chat/clear is a no-op on this stateless server — chat history lives in
// the client. Returning ok:true so the frontend knows it doesn't need to
// invent something to clear server-side.
app.post("/api/chat/clear", (req, res) => {
  logActivity({ type: "chat_clear", description: "client cleared chat (server is stateless)" });
  res.json({ ok: true, note: "server is stateless; client clears its own history" });
});

// /api/memory/save-session uses Haiku to summarize the provided history,
// then appends to ~/agent_home/memory/conversations/INDEX.md.
app.post("/api/memory/save-session", async (req, res) => {
  try {
    const { history = [], title } = req.body || {};
    if (!Array.isArray(history) || history.length === 0)
      return res.status(400).json({ error: "history (non-empty array) required in body" });

    const summary = await summarizeSession(history, title);
    const dir = path.join(AGENT_HOME, "memory", "conversations");
    await fs.mkdir(dir, { recursive: true });
    const indexFile = path.join(dir, "INDEX.md");
    const line = `\n## ${new Date().toISOString().slice(0, 19)} — ${title || summary.slice(0, 60)}\n${summary}\n`;
    await fs.appendFile(indexFile, line);
    logActivity({ type: "memory_save", description: "session summarized", file: indexFile, length: summary.length });
    res.json({ ok: true, file: indexFile, summary });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

async function summarizeSession(history, title) {
  const text = history.slice(-30).map((m) => {
    const c = typeof m.content === "string" ? m.content
      : (Array.isArray(m.content) ? m.content.map((b) =>
          b.type === "text" ? b.text :
          b.type === "tool_use" ? `[tool: ${b.name}(${JSON.stringify(b.input).slice(0,80)})]` :
          b.type === "tool_result" ? `[result: ${(typeof b.content === "string" ? b.content : "...").slice(0,200)}]` :
          ""
        ).join(" ") : "");
    return `${m.role}: ${c.slice(0, 600)}`;
  }).join("\n").slice(0, 12000);
  const r = await anthropic.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 400,
    system: [{ type: "text", text: "Resuma a conversa em pt-BR em 4-6 bullets curtas: o que o usuário pediu, o que o agente fez, resultado. Sem rodeios.", cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: `Título: ${title || "(sem título)"}\n\nConversa:\n${text}` }],
  });
  return r.content?.[0]?.type === "text" ? r.content[0].text.trim() : "(falha ao resumir)";
}

// ── /api/ping — ultra-light latency probe (no auth, no cache) ──────────────
app.get("/api/ping", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ timestamp: Date.now(), ok: true, server: "tokyo" });
});

// ── /api/workspace/* — tasks, notes, timezones, events ────────────────────
const sendWithEtag = (res, req, etag, payload) => {
  res.set("ETag", etag);
  if (req.headers["if-none-match"] === etag) return res.status(304).end();
  res.json(payload);
};

// Tasks
app.get("/api/workspace/tasks", (req, res) =>
  sendWithEtag(res, req, workspace.getEtag("tasks"), workspace.getTasks()));

app.post("/api/workspace/tasks", (req, res) => {
  try { res.json(workspace.addTask(req.body || {})); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

app.patch("/api/workspace/tasks/:id", (req, res) => {
  const t = workspace.updateTask(req.params.id, req.body || {});
  if (!t) return res.status(404).json({ error: "task not found" });
  res.json(t);
});

app.delete("/api/workspace/tasks/:id", (req, res) => {
  if (!workspace.deleteTask(req.params.id)) return res.status(404).json({ error: "task not found" });
  res.json({ ok: true });
});

app.post("/api/workspace/tasks/reorder", (req, res) => {
  try { res.json(workspace.reorderTasks(req.body)); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

// Notes
app.get("/api/workspace/notes", (req, res) =>
  sendWithEtag(res, req, workspace.getEtag("notes"), workspace.getNotes()));

app.put("/api/workspace/notes", (req, res) => {
  try { res.json(workspace.setNotes(req.body?.content ?? "")); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

// Timezones
app.get("/api/workspace/timezones", (req, res) =>
  sendWithEtag(res, req, workspace.getEtag("timezones"), workspace.getTimezones()));

app.put("/api/workspace/timezones", (req, res) => {
  try { res.json(workspace.setTimezones(req.body?.cities || [])); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

// Events (with optional ?month=YYYY-MM filter)
app.get("/api/workspace/events", (req, res) => {
  const data = workspace.getEvents(req.query.month);
  // ETag based on full events list — cheap and correct (filter is server-side)
  sendWithEtag(res, req, workspace.getEtag("events"), data);
});

app.post("/api/workspace/events", (req, res) => {
  try { res.json(workspace.addEvent(req.body || {})); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

app.patch("/api/workspace/events/:id", (req, res) => {
  const e = workspace.updateEvent(req.params.id, req.body || {});
  if (!e) return res.status(404).json({ error: "event not found" });
  res.json(e);
});

app.delete("/api/workspace/events/:id", (req, res) => {
  if (!workspace.deleteEvent(req.params.id)) return res.status(404).json({ error: "event not found" });
  res.json({ ok: true });
});

await initWorkspace();

// Chromium watchdog: every 10 min, kill any Playwright Chromium process older
// than 30 min. Belt-and-suspenders for the post-/api/chat closeBrowser() call.
setInterval(() => {
  try {
    const out = execSync(
      `ps -eo pid,etimes,cmd | awk '/ms-playwright.*chrome/ && !/awk/ && $2 > 1800 {print $1}'`,
      { encoding: "utf8" }
    ).trim();
    if (!out) return;
    const pids = out.split("\n").filter(Boolean);
    for (const pid of pids) {
      try { process.kill(Number(pid), "SIGKILL"); } catch {}
    }
    console.log(`[watchdog] killed ${pids.length} chrome procs > 30min old`);
    logActivity({ type: "watchdog_kill", description: `killed ${pids.length} stale chrome procs > 30min` });
  } catch { /* ignore */ }
}, 10 * 60 * 1000);

const server = app.listen(Number(PORT), "127.0.0.1", () => {
  console.log(`[openagent-server] listening on 127.0.0.1:${PORT} model=${CLAUDE_MODEL} display=${AGENT_DISPLAY}`);
  console.log(`[browser] proxy=${BROWSER_INFO.proxy_active ? BROWSER_INFO.proxy_server : "(none)"} locale=${BROWSER_INFO.locale} tz=${BROWSER_INFO.timezone}`);
});

const shutdown = async (sig) => {
  console.log(`[shutdown] ${sig}`);
  server.close();
  await flushWorkspace().catch(() => {});
  await closeBrowser().catch(() => {});
  process.exit(0);
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
