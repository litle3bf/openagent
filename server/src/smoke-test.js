#!/usr/bin/env node
// Smoke tests for openagent-server. Hits the local /api/chat with known prompts
// and asserts shape + behavior. Usage: API_BASE=http://localhost:3000 node smoke-test.js
import { promises as fs } from "node:fs";
import path from "node:path";

const BASE = process.env.API_BASE || "http://127.0.0.1:3000";
const AGENT_HOME = process.env.AGENT_HOME || "/root/agent_home";
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT || 60000);

async function runChat(payload, _unused, timeoutOverride) {
  const body = typeof payload === "string" ? { message: payload } : payload;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutOverride || TIMEOUT_MS);
  const res = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: ctrl.signal,
  });
  if (!res.ok) throw new Error(`http ${res.status}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const events = [];
  let buf = "";
  let sawDone = false;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split("\n\n");
    buf = parts.pop() ?? "";
    for (const part of parts) {
      let event = "", data = "";
      for (const line of part.split("\n")) {
        if (line.startsWith("event: ")) event = line.slice(7);
        else if (line.startsWith("data: ")) data += line.slice(6);
      }
      if (event && data) {
        try { events.push({ event, data: JSON.parse(data) }); }
        catch { /* malformed line */ }
        if (event === "done" || event === "error") sawDone = true;
      }
    }
    // Keep reading after `done` so trailing `suggestions` can arrive (~300-700ms).
    if (sawDone && events.some((e) => e.event === "suggestions")) break;
  }
  clearTimeout(t);
  return events;
}

const collectText = (events) =>
  events.filter((e) => e.event === "text").map((e) => e.data.delta).join("");
const collectTools = (events) =>
  events.filter((e) => e.event === "tool_use").map((e) => e.data);
const lastResult = (events) =>
  [...events].reverse().find((e) => e.event === "tool_result")?.data;
const lastUsage = (events) =>
  [...events].reverse().find((e) => e.event === "usage")?.data;

const TESTS = [
  {
    name: "responds with text only on simple greeting",
    message: "Apenas diga 'oi' em uma palavra. Não use nenhuma ferramenta.",
    check: (events) => {
      const tools = collectTools(events);
      if (tools.length > 0) return `expected 0 tools, got ${tools.length}`;
      const text = collectText(events).toLowerCase();
      if (!text.includes("oi") && !text.includes("olá")) return `expected oi/olá in text: "${text}"`;
      return null;
    },
  },
  {
    name: "executes bash and returns exit_code 0",
    message: "Rode no bash: echo SMOKE_OK_$(date +%s)",
    check: (events) => {
      const r = lastResult(events);
      if (!r) return "no tool_result";
      if (r.exit_code !== 0) return `exit_code=${r.exit_code}`;
      if (!r.output.includes("SMOKE_OK_")) return `output missing marker: ${r.output.slice(0, 80)}`;
      return null;
    },
  },
  {
    name: "creates a file in agent_home",
    message: "Crie o arquivo smoke.txt em /root/agent_home com o conteúdo: marker_xyz",
    check: (events) => {
      const r = lastResult(events);
      if (!r || r.exit_code !== 0) return `tool failed: ${JSON.stringify(r)}`;
      return null;
    },
    after: async () => {
      const p = path.join(AGENT_HOME, "smoke.txt");
      const c = await fs.readFile(p, "utf8").catch(() => "");
      if (!c.includes("marker_xyz")) throw new Error(`smoke.txt missing marker: ${c}`);
      await fs.unlink(p).catch(() => {});
    },
  },
  {
    name: "capability awareness (bash uses chromium-browser, not firefox)",
    message: "Use a tool bash para rodar exatamente: chromium-browser --version. Reporta a saída.",
    check: (events) => {
      const tools = collectTools(events);
      if (tools.length === 0) return "agent did not call any tool";
      const cmd = tools.map((t) => t.input?.command || "").join(" ;; ");
      if (/(\bfirefox\b|google-chrome)/i.test(cmd)) return `wrong binary: ${cmd}`;
      if (!/chromium-browser/i.test(cmd)) return `did not use chromium-browser: ${cmd}`;
      const r = lastResult(events);
      if (!r || r.exit_code !== 0) return `tool exit ${r?.exit_code}`;
      if (!/Chromium\s+\d+/i.test(r.output || "")) return `version not in output: ${(r.output || "").slice(0, 120)}`;
      return null;
    },
  },
  {
    name: "prompt cache fields are wired up correctly",
    message: "Diga 'cache' em uma palavra.",
    check: (events) => {
      const u = lastUsage(events);
      if (!u) return "no usage event";
      for (const k of ["input", "output", "cache_create", "cache_read"]) {
        if (typeof u[k] !== "number") return `usage.${k} missing or non-number`;

      }
      // Don't fail on cache_read=0 — Haiku 4.5 has 2048-token minimum, our
      // static prefix is ~850 tokens, so caching legitimately can't engage.
      // Just emit info so the operator can see the situation.
      const cached = u.cache_read > 0 || u.cache_create > 0;
      if (!cached) console.log(`    info: caching inactive (cached_in=${u.cache_create + u.cache_read} of input=${u.input}); switch to claude-sonnet-4-6 or extend system prompt past 2048 tokens to engage.`);
      return null;
    },
  },
  {
    name: "/api/files lists agent_home",
    message: null, // not a chat test
    direct: async () => {
      const r = await fetch(`${BASE}/api/files`);
      if (!r.ok) return `http ${r.status}`;
      const j = await r.json();
      if (!j.cwd?.endsWith("agent_home")) return `unexpected cwd: ${j.cwd}`;
      if (!Array.isArray(j.entries)) return `entries not array`;
      return null;
    },
  },
  {
    name: "browser_open returns auto-snapshot (url, title, interactive, text)",
    message: "Use APENAS browser_open para abrir https://example.com. Não use mais nenhuma tool. Reporta o título.",
    timeout: 90000,
    check: (events) => {
      const tools = collectTools(events);
      const opens = tools.filter((t) => t.name === "browser_open");
      if (opens.length === 0) return "no browser_open call";
      const reads = tools.filter((t) => t.name === "browser_read");
      if (reads.length > 0) return `agent unnecessarily called browser_read after open (snapshot should suffice)`;
      const results = events.filter((e) => e.event === "tool_result");
      const openResult = results.find((r) => /\"url\"/.test(r.data.output));
      if (!openResult) return "no open tool_result";
      const out = openResult.data.output;
      for (const field of ['"url"', '"title"', '"interactive"', '"text"']) {
        if (!out.includes(field)) return `snapshot missing field ${field}`;
      }
      if (!/Example Domain/i.test(out)) return `snapshot text missing 'Example Domain': ${out.slice(0, 300)}`;
      return null;
    },
  },
  {
    name: "browser_eval handles statements with const/return",
    message: "Use browser_eval com este script EXATO: const a = 7; const b = 6; return a * b. Reporta o valor de volta.",
    timeout: 60000,
    check: (events) => {
      const results = events.filter((e) => e.event === "tool_result");
      const evalRes = results.find((r) => r.data.output && r.data.output.includes('"result"'));
      if (!evalRes) return "no eval tool_result";
      if (!/\b42\b/.test(evalRes.data.output)) return `expected 42 in result, got: ${evalRes.data.output.slice(0, 200)}`;
      return null;
    },
  },
  {
    name: "browser network mode matches /api/health (proxy or direct)",
    message: "Use browser_open para abrir https://api.ipify.org. Não faça mais nada. (O snapshot ja vai te dar o IP no campo text.)",
    timeout: 90000,
    check: async (events) => {
      const results = events.filter((e) => e.event === "tool_result");
      const openRes = results.find((r) => /api\.ipify\.org/.test(r.data.output || ""));
      if (!openRes) return "no browser_open result for ipify";
      const m = openRes.data.output.match(/"text":"(\d+\.\d+\.\d+\.\d+)"/);
      if (!m) return `couldn't extract IP from snapshot: ${openRes.data.output.slice(0, 250)}`;
      const browserIp = m[1];
      const vpsIp = "198.13.53.179";

      // Read configured mode from health endpoint (handles never|always at runtime)
      const health = await fetch(`${BASE}/api/health`).then((r) => r.json());
      const mode = health?.browser?.proxy_mode || "always";

      if (mode === "always") {
        if (browserIp === vpsIp) return `proxy_mode=always but got VPS IP ${browserIp} — proxy probably out of GB or down`;
        console.log(`    info: proxy=ON, browser IP = ${browserIp} (VPS is ${vpsIp})`);
      } else {
        if (browserIp !== vpsIp) return `proxy_mode=${mode} but IP ${browserIp} differs from VPS ${vpsIp}`;
        console.log(`    info: proxy=OFF (mode=${mode}), browser using direct VPS IP ${browserIp}`);
      }
      return null;
    },
  },
  {
    name: "image input accepted (multimodal user message)",
    // 64x64 solid-red PNG — Anthropic rejects images < 4x4 reliably; 64x64 always works.
    payload: {
      message: "Em UMA palavra apenas, qual a cor predominante da imagem? (vermelho/azul/verde/etc)",
      images: [{
        media_type: "image/png",
        data: "iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAIAAADTED8xAAACwElEQVR4nO3TMQEAIAzAMEDI/ItCDDI4mijo031nFlSd3wHwkwFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkGYA0gxAmgFIMwBpBiDNAKQZgDQDkPYAdhEDGL4mMFkAAAAASUVORK5CYII=",
      }],
    },
    timeout: 60000,
    check: (events) => {
      const text = collectText(events).toLowerCase();
      if (!/vermelh|red/.test(text)) return `expected 'vermelho' in response, got: ${text.slice(0, 200)}`;
      return null;
    },
  },
  {
    name: "suggestions emitted after done (3 actionable items)",
    message: "Liste os arquivos no /root/agent_home com bash.",
    timeout: 60000,
    check: (events) => {
      const sug = events.find((e) => e.event === "suggestions");
      if (!sug) return "no suggestions event after done";
      const items = sug.data?.items;
      if (!Array.isArray(items) || items.length === 0) return "items empty";
      for (const it of items) {
        if (typeof it.label !== "string" || !it.label.trim()) return "item.label invalid";
        if (typeof it.prompt !== "string" || !it.prompt.trim()) return "item.prompt invalid";
        if (it.label.length > 60) return `label too long: ${it.label}`;
        if (it.prompt.length > 200) return `prompt too long: ${it.prompt}`;
      }
      return null;
    },
  },
  {
    name: "continue button: history ending in user can be appended (no 400)",
    payload: {
      // Simulates the Continue button: history ends with assistant tool_use + user tool_result,
      // then frontend sends another user message. Server must merge into one user turn.
      message: "Apenas confirme com OK em uma palavra.",
      history: [
        { role: "user", content: "Liste arquivos com bash." },
        { role: "assistant", content: [
          { type: "text", text: "Vou listar." },
          { type: "tool_use", id: "toolu_test_123", name: "bash", input: { command: "ls /tmp | head -3" } },
        ]},
        { role: "user", content: [
          { type: "tool_result", tool_use_id: "toolu_test_123", content: "exit_code=0\nfile1\nfile2\nfile3" },
        ]},
      ],
    },
    timeout: 60000,
    check: (events) => {
      const err = events.find((e) => e.event === "error");
      if (err) return `error event: ${err.data.message?.slice(0, 200)}`;
      const text = collectText(events).toLowerCase();
      if (!text.includes("ok")) return `expected OK in response, got: ${text.slice(0, 200)}`;
      return null;
    },
  },
  {
    name: "client abort cleanly stops stream (no server crash)",
    message: null,
    direct: async () => {
      // Start a request, abort early, then verify health still works.
      const ctrl = new AbortController();
      const promise = fetch(`${BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Conta de 1 a 100 em palavras, devagar." }),
        signal: ctrl.signal,
      }).then((r) => r.body?.getReader().read()).catch(() => null);
      // Let the stream start, then abort
      await new Promise((r) => setTimeout(r, 800));
      ctrl.abort();
      await promise;
      // Give server a moment to clean up
      await new Promise((r) => setTimeout(r, 500));
      const h = await fetch(`${BASE}/api/health`).then((r) => r.json()).catch(() => null);
      if (!h?.ok) return "health check failed after abort";
      return null;
    },
  },
  {
    name: "/api/terminal SSE emits open + line",
    message: null,
    direct: async () => {
      const fs = await import("node:fs/promises");
      const marker = `smoke_${Date.now()}`;
      // Write a marker line; the SSE tail should pick it up
      const ctrl = new AbortController();
      const sseRes = await fetch(`${BASE}/api/terminal`, { signal: ctrl.signal });
      const reader = sseRes.body.getReader();
      const decoder = new TextDecoder();
      // Append marker after subscribing
      setTimeout(() => fs.appendFile("/var/log/openagent/agent.log", marker + "\n").catch(() => {}), 200);
      let buf = "", sawOpen = false, sawMarker = false;
      const t0 = Date.now();
      while (Date.now() - t0 < 5000) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        if (buf.includes("event: open")) sawOpen = true;
        if (buf.includes(marker)) { sawMarker = true; break; }
      }
      ctrl.abort();
      if (!sawOpen) return "no 'open' event";
      if (!sawMarker) return `marker '${marker}' not seen in 5s`;
      return null;
    },
  },
];

const main = async () => {
  console.log(`smoke tests against ${BASE}\n`);
  let pass = 0, fail = 0;
  // Warm cache by sending an initial throwaway request, so test 5 sees cache_read > 0
  try { await runChat("ping", []); } catch {}

  for (const t of TESTS) {
    process.stdout.write(`▸ ${t.name} ... `);
    const t0 = Date.now();
    try {
      let err;
      if (t.direct) {
        err = await t.direct();
      } else {
        const events = await runChat(t.payload || t.message, undefined, t.timeout);
        err = await t.check(events);
      }
      if (err) { console.log(`✗  ${err}`); fail++; await t.cleanup?.(); continue; }
      if (t.after) await t.after();
      console.log(`✓  ${Date.now() - t0}ms`);
      pass++;
      await t.cleanup?.();
    } catch (e) {
      console.log(`✗  ${e.message || e}`);
      fail++;
    }
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
};

main();
