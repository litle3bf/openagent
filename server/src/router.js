// Mode router: classifies a user message and picks the right specialized mode.
// Two-layer:
//   1. /command prefix  →  exact match (cheapest, deterministic)
//   2. Keyword heuristic →  catches obvious cases (free)
//   3. Haiku classifier  →  fallback for ambiguous (~$0.0002 per call, ~200ms)
//
// Returns { mode: string, source: "command"|"heuristic"|"llm"|"default" }.

import Anthropic from "@anthropic-ai/sdk";
import { listModeNames } from "./modes.js";

const PREFIX_RE = /^\/(\w+)\s*/;

const HEURISTICS = [
  // Visual & social go BEFORE coding so "abre google" doesn't get caught by other patterns.
  { mode: "social",   re: /\b(post(a|ar|agem)?|tweet|insta(gram)?|linkedin|facebook|story|comente|responde dm|engaj)\b/i },
  { mode: "visual",   re: /\b(abr[ae]|click|cliqu|navegu?[ae]|preench[ae]|login|logar|tela|janela|fechar aba|cadastr|screenshot)\b/i },
  // Coding catches CLI/system actions ("verifica X", "lista Y", "rode Z", "instala W")
  { mode: "coding",   re: /\b(crie?|escreva?|fix|conserta|refator|corrige|debug|teste?|rode|execute|implemente|verifica|cheq[au]e|lista[r]?|mostra|exibe|veja|instala|desinstala|atualiza|reinicia|status|grep|cat|ls|df|du|ps|top|free|systemctl|docker|git|npm|pip|apt)\b/i },
  { mode: "research", re: /\b(pesquis|busca|encontra|comparativo|review|qual.*melhor|quanto custa|quanto vale|preço|diferença entre|alternativa)\b/i },
  // Quick is LAST — only short interrogatives that clearly don't need action
  { mode: "quick",    re: /^(qual (é )?(a|o)|quanto (é|vale|dá)|quem (é|foi)|quando|onde fica|porque|por que|por quê|o que (é|significa)|defina|explique brevemente|me lembra|capital de)/i },
];

export function classifyByCommand(message) {
  const m = (message || "").match(PREFIX_RE);
  if (!m) return null;
  const cmd = m[1].toLowerCase();
  if (listModeNames().includes(cmd)) {
    return { mode: cmd, source: "command", message: message.slice(m[0].length) };
  }
  return null;
}

export function classifyByHeuristic(message) {
  const trimmed = (message || "").trim();
  if (!trimmed) return null;
  for (const { mode, re } of HEURISTICS) {
    if (re.test(trimmed)) return { mode, source: "heuristic", message: trimmed };
  }
  return null;
}

export async function classifyByLLM(message, anthropicClient, model) {
  const sys = `Você é um classificador de intenções. Categorize a mensagem em UM destes modos:
- quick: pergunta simples, sem ação no PC
- research: pesquisa de informação, coleta de dados
- visual: navegação interativa em sites/apps (login, preencher form, clicar)
- coding: escrever/debugar código
- social: postar ou interagir em redes sociais

Responda APENAS o nome do modo, em uma palavra. Sem explicação.`;
  try {
    const r = await anthropicClient.messages.create({
      model: model || "claude-haiku-4-5-20251001",
      max_tokens: 16,
      system: [{ type: "text", text: sys, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: message.slice(0, 500) }],
    });
    const out = r.content?.[0]?.type === "text" ? r.content[0].text.trim().toLowerCase() : "";
    const valid = listModeNames();
    if (valid.includes(out)) return { mode: out, source: "llm", message };
  } catch { /* fallthrough */ }
  return null;
}

/**
 * Pick a mode for an incoming message.
 * If forcedMode is provided (from request body), that wins.
 * Otherwise: command → heuristic → LLM → default.
 */
export async function selectMode({ message, forcedMode, anthropicClient, classifierModel } = {}) {
  if (forcedMode && listModeNames().includes(forcedMode)) {
    return { mode: forcedMode, source: "forced", message };
  }
  return (
    classifyByCommand(message) ||
    classifyByHeuristic(message) ||
    (await classifyByLLM(message, anthropicClient, classifierModel)) ||
    { mode: "default", source: "default", message }
  );
}
